package com.cs308.store.order;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.catalog.OrderableVariant;
import com.cs308.store.catalog.ProductVariant;
import com.cs308.store.catalog.ProductVariantRepository;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.payment.PaymentGateway;
import com.cs308.store.user.UserRepository;

/** Placing an order (requirements 3, 4, 18; SCRUM-26) and cancelling it (requirement 14; SCRUM-61). */
@Service
public class OrderService {

    private final OrderRepository orders;
    private final OrderItemRepository orderItems;
    private final ProductVariantRepository variants;
    private final InvoiceRepository invoices;
    private final PaymentGateway paymentGateway;
    private final ApplicationEventPublisher events;
    private final UserRepository users;

    public OrderService(OrderRepository orders, OrderItemRepository orderItems, InvoiceRepository invoices,
            ProductVariantRepository variants, PaymentGateway paymentGateway, ApplicationEventPublisher events,
            UserRepository users) {
        this.orders = orders;
        this.orderItems = orderItems;
        this.invoices = invoices;
        this.variants = variants;
        this.paymentGateway = paymentGateway;
        this.events = events;
        this.users = users;
    }

    /**
     * Turns the cart into an order, all in one transaction. If any step throws, everything done
     * before it is rolled back: no stock change, no order, no lines.
     *
     * 1. Merge lines with the same variant (the database allows a variant once per order).
     * 2. Load price, cost and names from the database. Unknown or deactivated variants stop here,
     *    before any stock is touched.
     * 3. Take the items out of stock with one atomic UPDATE per variant, in ascending id order.
     *    The fixed order means two orders that share variants lock rows in the same order and
     *    cannot deadlock. 0 rows updated means not enough stock: the whole order fails.
     * 4. Charge the card only after the stock is reserved, so a stock failure never charges.
     *    Once the payment is approved, add the quantities to each product's sales count (SCRUM-47).
     *    If the bank declines (PaymentDeclinedException, 402), the stock changes are rolled back too.
     * 5. Save the order (PROCESSING) and its lines with the prices copied in.
     * 6. Create its invoice (requirement 4, SCRUM-36) with the tax ID given at checkout, and keep
     *    that tax ID in the customer's profile for next time (SCRUM-59). It is in the same
     *    transaction, so there is never an order without an invoice.
     * 7. Announce the invoice. InvoiceMailListener emails it only after this transaction commits,
     *    so a rolled-back order never sends mail (SCRUM-38).
     */
    @Transactional
    public OrderResponse place(long userId, PlaceOrderRequest request) {
        SortedMap<Long, Integer> quantities = mergeQuantities(request.items());

        Map<Long, OrderableVariant> byId = variants.findOrderable(quantities.keySet()).stream()
                .collect(Collectors.toMap(OrderableVariant::getVariantId, Function.identity()));
        for (Long variantId : quantities.keySet()) {
            OrderableVariant variant = byId.get(variantId);
            if (variant == null || !Boolean.TRUE.equals(variant.getActive())) {
                throw new NotFoundException("Product variant " + variantId + " is not available");
            }
        }

        BigDecimal total = BigDecimal.ZERO;
        for (Map.Entry<Long, Integer> line : quantities.entrySet()) {
            OrderableVariant variant = byId.get(line.getKey());
            if (variants.decreaseStock(line.getKey(), line.getValue()) == 0) {
                throw new ConflictException("Not enough stock for " + variant.getProductName() + " ("
                        + label(variant) + ")");
            }
            total = total.add(variant.getUnitPrice().multiply(BigDecimal.valueOf(line.getValue())));
        }

        String paymentRef = paymentGateway.charge(total, request.cardNumber());

        // Count the sale for the "Popular" sort. Only after the payment is approved, and in
        // ascending product id order, so two orders that share products lock them in the same
        // order and cannot deadlock (the same idea as the stock decrease above).
        SortedMap<Long, Integer> soldPerProduct = new TreeMap<>();
        for (Map.Entry<Long, Integer> line : quantities.entrySet()) {
            soldPerProduct.merge(byId.get(line.getKey()).getProductId(), line.getValue(), Integer::sum);
        }
        soldPerProduct.forEach(variants::increaseSalesCount);

        Order order = orders.save(new Order(userId, total, request.shippingAddress().trim(),
                request.billingAddress().trim(), request.cardLast4(), paymentRef));

        List<OrderItem> items = new ArrayList<>();
        for (Map.Entry<Long, Integer> line : quantities.entrySet()) {
            OrderableVariant variant = byId.get(line.getKey());
            items.add(new OrderItem(order.getId(), line.getKey(), line.getValue(), variant.getUnitPrice(),
                    variant.getDiscountRate(), variant.getUnitCost(), variant.getProductName(), label(variant)));
        }
        orderItems.saveAll(items);

        // Every invoice has a tax ID (SCRUM-59). The invoice keeps its own copy, so a later profile
        // change cannot alter it (requirement 14); the profile gets it too, to fill in the next checkout.
        String taxId = request.taxId().trim();
        users.findById(userId).ifPresent(user -> user.setTaxId(taxId));
        Invoice invoice = invoices.save(new Invoice(order.getId(), InvoiceNumbers.of(order), total, taxId));
        events.publishEvent(new InvoiceIssuedEvent(userId, order.getId()));

        return OrderResponse.from(order, items, invoice);
    }

    /**
     * Cancels the customer's own order, undoes what placing it did to the catalog and gives the
     * money back (SCRUM-79), all in one transaction.
     *
     * 1. Lock the order row. DeliveryService locks the same row, so if a product manager ships the
     *    order at the same moment, one of the two waits and then sees the new status. A double click
     *    on "Cancel order" cannot give the stock back twice for the same reason.
     * 2. Only a PROCESSING order can be cancelled, anything else is a 409.
     * 3. Give the stock back per variant, then lower the sales count per product. Both go in
     *    ascending id order, the same order place() uses, so the two cannot deadlock.
     * 4. Refund the full amount last, like ReturnService: if the bank fails, everything above is
     *    rolled back and the order stays as it was.
     *
     * The order, its lines and its invoice stay in the database as a record.
     *
     * @param userId always the id from the token. Another customer's order answers 404, so nobody
     *               can find out which order numbers exist.
     */
    @Transactional
    public OrderStatusResponse cancel(long userId, long orderId) {
        Order order = orders.findWithLockByIdAndUserId(orderId, userId)
                .orElseThrow(() -> new NotFoundException("Order not found"));
        if (!order.isCancellable()) {
            throw new ConflictException(whyNotCancellable(order.getStatus()));
        }

        SortedMap<Long, Integer> quantities = new TreeMap<>();
        for (OrderItem item : orderItems.findByOrderId(orderId)) {
            quantities.merge(item.getVariantId(), item.getQuantity(), Integer::sum);
        }
        // An order line keeps the variant but not the product, and sales are counted per product.
        SortedMap<Long, Integer> soldPerProduct = new TreeMap<>();
        for (ProductVariant variant : variants.findAllById(quantities.keySet())) {
            soldPerProduct.merge(variant.getProductId(), quantities.get(variant.getId()), Integer::sum);
        }

        order.cancel();
        quantities.forEach(variants::increaseStock);
        soldPerProduct.forEach(variants::decreaseSalesCount);
        paymentGateway.refund(order.getPaymentRef(), order.getTotalAmount());
        return OrderStatusResponse.from(order);
    }

    /** The customer reads this message on the order history page. */
    private static String whyNotCancellable(OrderStatus status) {
        return switch (status) {
            case CANCELLED -> "This order is already cancelled";
            case DELIVERED -> "This order was already delivered, so it cannot be cancelled";
            default -> "This order is already on its way, so it cannot be cancelled";
        };
    }

    /** Adds up lines that name the same variant. A TreeMap keeps the variant ids in ascending order. */
    static SortedMap<Long, Integer> mergeQuantities(List<OrderLineRequest> lines) {
        SortedMap<Long, Integer> quantities = new TreeMap<>();
        for (OrderLineRequest line : lines) {
            quantities.merge(line.variantId(), line.quantity(), Integer::sum);
        }
        return quantities;
    }

    /** For example "M / Black". */
    private static String label(OrderableVariant variant) {
        return variant.getSize() + " / " + variant.getColor();
    }
}
