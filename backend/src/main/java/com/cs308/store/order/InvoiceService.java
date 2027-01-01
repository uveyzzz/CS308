package com.cs308.store.order;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.NotFoundException;
import com.cs308.store.user.User;
import com.cs308.store.user.UserRepository;

/** Reading an invoice, as JSON or as a PDF: by its customer (requirement 4, SCRUM-36) or by a sales manager (SCRUM-68). */
@Service
public class InvoiceService {

    private final OrderRepository orders;
    private final OrderItemRepository orderItems;
    private final InvoiceRepository invoices;
    private final UserRepository users;
    private final ReturnRequestRepository returns;
    private final InvoicePdfRenderer pdfRenderer;

    public InvoiceService(OrderRepository orders, OrderItemRepository orderItems, InvoiceRepository invoices,
            UserRepository users, ReturnRequestRepository returns, InvoicePdfRenderer pdfRenderer) {
        this.orders = orders;
        this.orderItems = orderItems;
        this.invoices = invoices;
        this.users = users;
        this.returns = returns;
        this.pdfRenderer = pdfRenderer;
    }

    /**
     * The invoice of one of the customer's own orders. Someone else's order gets the same 404 as an
     * order that does not exist, so customers cannot find out which order ids are in use.
     */
    @Transactional(readOnly = true)
    public InvoiceResponse getForCustomer(long userId, long orderId) {
        Order order = orders.findById(orderId)
                .filter(o -> o.getUserId() == userId)
                .orElseThrow(InvoiceService::notFound);
        Invoice invoice = invoices.findByOrderId(orderId).orElseThrow(InvoiceService::notFound);
        return toResponse(invoice, order);
    }

    /**
     * Any invoice, by its id, for the sales manager (SCRUM-68, requirement 11). Who may call this is
     * decided by the controller and SecurityConfig, not here.
     */
    @Transactional(readOnly = true)
    public InvoiceResponse getForSalesManager(long invoiceId) {
        Invoice invoice = invoices.findById(invoiceId).orElseThrow(InvoiceService::notFound);
        Order order = orders.findById(invoice.getOrderId()).orElseThrow(InvoiceService::notFound);
        return toResponse(invoice, order);
    }

    /** The invoice with the customer who placed the order and the lines as they were paid. */
    private InvoiceResponse toResponse(Invoice invoice, Order order) {
        User customer = users.findById(order.getUserId()).orElseThrow(InvoiceService::notFound);
        return new InvoiceResponse(invoice.getId(), invoice.getInvoiceNumber(), invoice.getIssuedAt(), order.getId(),
                customer.getFullName(), customer.getEmail(), invoice.getCustomerTaxId(), order.getBillingAddress(),
                order.getShippingAddress(), order.getCardLast4(), linesOf(invoice), invoice.getTotalAmount(),
                invoice.getType());
    }

    /** Every line of the order on a sales invoice, only the returned items on a return invoice. */
    private List<InvoiceResponse.Line> linesOf(Invoice invoice) {
        if (invoice.getType() == InvoiceType.SALE) {
            return orderItems.findByOrderIdOrderByIdAsc(invoice.getOrderId()).stream()
                    .map(item -> InvoiceResponse.Line.from(item))
                    .toList();
        }
        ReturnRequest request = returns.findById(invoice.getReturnRequestId()).orElseThrow(InvoiceService::notFound);
        OrderItem item = orderItems.findById(request.getOrderItemId()).orElseThrow(InvoiceService::notFound);
        return List.of(InvoiceResponse.Line.from(item, request));
    }

    /** A PDF file and the name to save it under. */
    public record InvoicePdf(String fileName, byte[] content) {
    }

    /** The same invoice as a PDF file, named after its invoice number. */
    @Transactional(readOnly = true)
    public InvoicePdf pdfForCustomer(long userId, long orderId) {
        return toPdf(getForCustomer(userId, orderId));
    }

    /**
     * The invoice of a refund as a PDF, for the customer who got it (SCRUM-76). The return has to
     * belong to the given order, and the order to the customer; anything else is the same 404.
     */
    @Transactional(readOnly = true)
    public InvoicePdf returnPdfForCustomer(long userId, long orderId, long returnId) {
        Order order = orders.findById(orderId)
                .filter(o -> o.getUserId() == userId)
                .orElseThrow(InvoiceService::notFound);
        Invoice invoice = invoices.findByReturnRequestId(returnId)
                .filter(i -> i.getOrderId() == orderId)
                .orElseThrow(InvoiceService::notFound);
        return toPdf(toResponse(invoice, order));
    }

    /** Any invoice as a PDF for the sales manager (SCRUM-68): the same file the customer gets. */
    @Transactional(readOnly = true)
    public InvoicePdf pdfForSalesManager(long invoiceId) {
        return toPdf(getForSalesManager(invoiceId));
    }

    private InvoicePdf toPdf(InvoiceResponse invoice) {
        return new InvoicePdf(invoice.invoiceNumber() + ".pdf", pdfRenderer.render(invoice));
    }

    private static NotFoundException notFound() {
        return new NotFoundException("Invoice not found");
    }
}
