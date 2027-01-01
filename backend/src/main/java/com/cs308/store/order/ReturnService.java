package com.cs308.store.order;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.catalog.ProductVariantRepository;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.common.PageResponse;
import com.cs308.store.payment.PaymentGateway;

/** Returning products and refunding them (requirements 14 and 16, SCRUM-66). */
@Service
public class ReturnService {

    static final int MAX_PAGE_SIZE = 50;

    private final ReturnRequestRepository returns;
    private final OrderRepository orders;
    private final OrderItemRepository orderItems;
    private final InvoiceRepository invoices;
    private final ProductVariantRepository variants;
    private final PaymentGateway paymentGateway;
    private final ApplicationEventPublisher events;

    public ReturnService(ReturnRequestRepository returns, OrderRepository orders, OrderItemRepository orderItems,
            InvoiceRepository invoices, ProductVariantRepository variants, PaymentGateway paymentGateway,
            ApplicationEventPublisher events) {
        this.returns = returns;
        this.orders = orders;
        this.orderItems = orderItems;
        this.invoices = invoices;
        this.variants = variants;
        this.paymentGateway = paymentGateway;
        this.events = events;
    }

    /**
     * The customer asks to return some items of one line of their own order. Nothing else changes
     * yet: the sales manager decides first.
     *
     * The order row is locked while the returns of the line are counted. Without the lock, two
     * requests at the same moment could both see "1 left" and return the same item twice.
     *
     * @param userId always the id from the token; another customer's order answers 404
     */
    @Transactional
    public ReturnSummary request(long userId, long orderId, NewReturnRequest request) {
        Order order = orders.findWithLockByIdAndUserId(orderId, userId)
                .orElseThrow(() -> new NotFoundException("Order not found"));
        if (order.getStatus() != OrderStatus.DELIVERED) {
            throw new ConflictException("Only products of a delivered order can be returned");
        }
        if (!order.isReturnable(Instant.now())) {
            throw new ConflictException("Products can be returned within " + Order.RETURN_DAYS
                    + " days of the purchase");
        }
        OrderItem item = orderItems.findByOrderId(orderId).stream()
                .filter(line -> line.getId().equals(request.orderItemId()))
                .findFirst()
                .orElseThrow(() -> new NotFoundException("This product is not in the order"));

        int left = quantityLeft(item, returns.findByOrderItemIdInOrderByIdAsc(List.of(item.getId())).stream()
                .map(earlier -> ReturnSummary.from(earlier, null))
                .toList());
        if (left == 0) {
            throw new ConflictException("A return was already requested for this product");
        }
        if (request.quantity() > left) {
            throw new FieldValidationException("quantity", "You can return at most " + left);
        }
        String reason = request.reason() == null || request.reason().isBlank() ? null : request.reason().trim();
        return ReturnSummary.from(returns.save(new ReturnRequest(item, request.quantity(), reason)), null);
    }

    /** How many items of the line can still be returned. A rejected return does not count. */
    static int quantityLeft(OrderItem item, List<ReturnSummary> returnsOfItem) {
        int taken = returnsOfItem.stream()
                .filter(r -> r.status() != ReturnStatus.REJECTED)
                .mapToInt(ReturnSummary::quantity)
                .sum();
        return Math.max(item.getQuantity() - taken, 0);
    }

    /** @param open true for returns that wait for the sales manager, false for finished ones, null for all */
    @Transactional(readOnly = true)
    public PageResponse<ReturnRow> list(Boolean open, int page, int size) {
        List<ReturnStatus> statuses = Arrays.stream(ReturnStatus.values())
                .filter(status -> open == null || status.isOpen() == open)
                .toList();
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        return PageResponse.from(returns.findRows(statuses, pageable), row -> row);
    }

    /**
     * The sales manager moves a return: approve or reject it, and after an approval refund it once
     * the product is back in the store.
     *
     * The refund is one transaction. The row is locked first, so a double click pays once. The stock
     * goes back to the same variant, the return invoice is created (SCRUM-76), and the bank is called
     * last: if it fails, everything is rolled back. The customer is emailed after the commit
     * (ReturnMailListener).
     */
    @Transactional
    public ReturnSummary changeStatus(long returnId, ReturnStatus target) {
        ReturnRequest request = returns.findWithLockById(returnId)
                .orElseThrow(() -> new NotFoundException("Return not found"));
        if (!request.getStatus().canBecome(target)) {
            throw new ConflictException("This return is " + request.getStatus().name().toLowerCase(Locale.ROOT)
                    + " and cannot become " + target.name().toLowerCase(Locale.ROOT));
        }
        String invoiceNumber = null;
        if (target == ReturnStatus.REFUNDED) {
            invoiceNumber = refund(request);
        } else {
            request.decide(target);
        }
        events.publishEvent(new ReturnStatusChangedEvent(returnId, target));
        return ReturnSummary.from(request, invoiceNumber);
    }

    /** @return the number of the return invoice */
    private String refund(ReturnRequest request) {
        OrderItem item = orderItems.findById(request.getOrderItemId())
                .orElseThrow(() -> new NotFoundException("Order line not found"));
        Order order = orders.findById(item.getOrderId())
                .orElseThrow(() -> new NotFoundException("Order not found"));
        variants.increaseStock(item.getVariantId(), request.getQuantity());
        String taxId = invoices.findByOrderId(order.getId()).map(Invoice::getCustomerTaxId).orElse(null);
        Invoice invoice = invoices.save(Invoice.forReturn(order.getId(), request, taxId));
        request.refund(paymentGateway.refund(order.getPaymentRef(), request.getRefundAmount()));
        return invoice.getInvoiceNumber();
    }
}
