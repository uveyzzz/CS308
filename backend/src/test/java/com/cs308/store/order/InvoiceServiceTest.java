package com.cs308.store.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.common.NotFoundException;
import com.cs308.store.user.User;
import com.cs308.store.user.UserRepository;

class InvoiceServiceTest {

    private static final long OWNER = 7L;
    private static final long OTHER_CUSTOMER = 8L;
    private static final long ORDER_ID = 42L;

    private OrderRepository orders;
    private OrderItemRepository orderItems;
    private InvoiceRepository invoices;
    private UserRepository users;
    private ReturnRequestRepository returns;
    private InvoicePdfRenderer pdfRenderer;
    private InvoiceService service;

    @BeforeEach
    void setUp() {
        orders = mock(OrderRepository.class);
        orderItems = mock(OrderItemRepository.class);
        invoices = mock(InvoiceRepository.class);
        users = mock(UserRepository.class);
        returns = mock(ReturnRequestRepository.class);
        pdfRenderer = mock(InvoicePdfRenderer.class);
        service = new InvoiceService(orders, orderItems, invoices, users, returns, pdfRenderer);

        Order order = new Order(OWNER, new BigDecimal("279.80"), "Tuzla, Istanbul", "Kadikoy, Istanbul", "1111", "MOCK-1");
        ReflectionTestUtils.setField(order, "id", ORDER_ID);
        given(orders.findById(ORDER_ID)).willReturn(Optional.of(order));
        given(invoices.findByOrderId(ORDER_ID))
                .willReturn(Optional.of(new Invoice(ORDER_ID, "INV-2026-000042", new BigDecimal("279.80"))));
        given(orderItems.findByOrderIdOrderByIdAsc(ORDER_ID)).willReturn(List.of(
                new OrderItem(ORDER_ID, 10L, 2, new BigDecimal("79.90"), new BigDecimal("20.00"),
                        new BigDecimal("40.00"), "Basic Tee", "M / Black"),
                new OrderItem(ORDER_ID, 11L, 1, new BigDecimal("120.00"), new BigDecimal("0.00"),
                        new BigDecimal("60.00"), "Hoodie", "L / Grey")));
        User customer = mock(User.class);
        given(customer.getFullName()).willReturn("Ali Veli");
        given(customer.getEmail()).willReturn("ali@test.com");
        given(users.findById(OWNER)).willReturn(Optional.of(customer));
    }

    @Test
    void ownerSeesTheInvoiceWithTheOrdersAddressesAndCard() {
        InvoiceResponse invoice = service.getForCustomer(OWNER, ORDER_ID);

        assertThat(invoice.invoiceNumber()).isEqualTo("INV-2026-000042");
        assertThat(invoice.customerName()).isEqualTo("Ali Veli");
        assertThat(invoice.billingAddress()).isEqualTo("Kadikoy, Istanbul");
        assertThat(invoice.shippingAddress()).isEqualTo("Tuzla, Istanbul");
        assertThat(invoice.cardLast4()).isEqualTo("1111");
        assertThat(invoice.totalAmount()).isEqualByComparingTo("279.80");
    }

    @Test
    void theInvoiceShowsTheTaxIdItWasIssuedWithNotTheCurrentProfile() {
        given(invoices.findByOrderId(ORDER_ID)).willReturn(Optional.of(
                new Invoice(ORDER_ID, "INV-2026-000042", new BigDecimal("279.80"), "12345678901")));
        // The customer changed the profile after the order.
        given(users.findById(OWNER).orElseThrow().getTaxId()).willReturn("99999999999");

        InvoiceResponse invoice = service.getForCustomer(OWNER, ORDER_ID);

        assertThat(invoice.customerTaxId()).isEqualTo("12345678901");
    }

    @Test
    void anInvoiceWithoutATaxIdHasNone() {
        assertThat(service.getForCustomer(OWNER, ORDER_ID).customerTaxId()).isNull();
    }

    @Test
    void linesUseThePricesPaidAtPurchaseTime() {
        InvoiceResponse invoice = service.getForCustomer(OWNER, ORDER_ID);

        assertThat(invoice.lines()).hasSize(2);
        InvoiceResponse.Line tee = invoice.lines().get(0);
        assertThat(tee.productName()).isEqualTo("Basic Tee");
        assertThat(tee.variantLabel()).isEqualTo("M / Black");
        assertThat(tee.unitPrice()).isEqualByComparingTo("79.90");
        assertThat(tee.lineTotal()).isEqualByComparingTo("159.80");
    }

    @Test
    void anotherCustomerGetsNotFound() {
        assertThatThrownBy(() -> service.getForCustomer(OTHER_CUSTOMER, ORDER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void anotherCustomerGetsTheSameAnswerAsForAMissingOrder() {
        given(orders.findById(999L)).willReturn(Optional.empty());

        String foreign = catchMessage(() -> service.getForCustomer(OTHER_CUSTOMER, ORDER_ID));
        String missing = catchMessage(() -> service.getForCustomer(OWNER, 999L));

        assertThat(foreign).isEqualTo(missing);
    }

    @Test
    void anotherCustomerCannotDownloadThePdf() {
        assertThatThrownBy(() -> service.pdfForCustomer(OTHER_CUSTOMER, ORDER_ID))
                .isInstanceOf(NotFoundException.class);
        verify(pdfRenderer, never()).render(any());
    }

    @Test
    void pdfIsNamedAfterTheInvoiceNumber() {
        given(pdfRenderer.render(any())).willReturn(new byte[] { 1, 2, 3 });

        InvoiceService.InvoicePdf pdf = service.pdfForCustomer(OWNER, ORDER_ID);

        assertThat(pdf.fileName()).isEqualTo("INV-2026-000042.pdf");
        assertThat(pdf.content()).containsExactly(1, 2, 3);
    }

    // SCRUM-68: the sales manager opens any invoice by its id.

    private static final long INVOICE_ID = 3L;

    private void invoiceHasId() {
        Invoice invoice = invoices.findByOrderId(ORDER_ID).orElseThrow();
        ReflectionTestUtils.setField(invoice, "id", INVOICE_ID);
        given(invoices.findById(INVOICE_ID)).willReturn(Optional.of(invoice));
    }

    @Test
    void salesManagerSeesAnyInvoiceWithTheCustomerWhoPlacedTheOrder() {
        invoiceHasId();

        InvoiceResponse invoice = service.getForSalesManager(INVOICE_ID);

        assertThat(invoice.invoiceId()).isEqualTo(INVOICE_ID);
        assertThat(invoice.invoiceNumber()).isEqualTo("INV-2026-000042");
        assertThat(invoice.orderId()).isEqualTo(ORDER_ID);
        assertThat(invoice.customerName()).isEqualTo("Ali Veli");
        assertThat(invoice.customerEmail()).isEqualTo("ali@test.com");
        assertThat(invoice.lines()).hasSize(2);
        assertThat(invoice.totalAmount()).isEqualByComparingTo("279.80");
    }

    @Test
    void salesManagerGetsTheSameInvoiceAsTheCustomer() {
        invoiceHasId();

        assertThat(service.getForSalesManager(INVOICE_ID)).isEqualTo(service.getForCustomer(OWNER, ORDER_ID));
    }

    @Test
    void anUnknownInvoiceIdIsNotFoundAndNoPdfIsMade() {
        given(invoices.findById(999L)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service.getForSalesManager(999L)).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.pdfForSalesManager(999L)).isInstanceOf(NotFoundException.class);
        verify(pdfRenderer, never()).render(any());
    }

    @Test
    void salesManagersPdfIsNamedAfterTheInvoiceNumber() {
        invoiceHasId();
        given(pdfRenderer.render(any())).willReturn(new byte[] { 1, 2, 3 });

        InvoiceService.InvoicePdf pdf = service.pdfForSalesManager(INVOICE_ID);

        assertThat(pdf.fileName()).isEqualTo("INV-2026-000042.pdf");
        assertThat(pdf.content()).containsExactly(1, 2, 3);
    }

    // SCRUM-76: the invoice of a refund.

    private static final long RETURN_ID = 3L;
    private static final long RETURN_INVOICE_ID = 9L;

    /** One of the two tees of the order was returned. */
    private void oneTeeWasRefunded() {
        OrderItem tee = orderItems.findByOrderIdOrderByIdAsc(ORDER_ID).get(0);
        ReflectionTestUtils.setField(tee, "id", 20L);
        ReturnRequest request = new ReturnRequest(tee, 1, null);
        ReflectionTestUtils.setField(request, "id", RETURN_ID);
        Invoice invoice = Invoice.forReturn(ORDER_ID, request, "12345678901");
        ReflectionTestUtils.setField(invoice, "id", RETURN_INVOICE_ID);
        given(orderItems.findById(20L)).willReturn(Optional.of(tee));
        given(returns.findById(RETURN_ID)).willReturn(Optional.of(request));
        given(invoices.findById(RETURN_INVOICE_ID)).willReturn(Optional.of(invoice));
        given(invoices.findByReturnRequestId(RETURN_ID)).willReturn(Optional.of(invoice));
        given(pdfRenderer.render(any())).willReturn(new byte[] { 1 });
    }

    @Test
    void aReturnInvoiceHasOnlyTheReturnedItems() {
        oneTeeWasRefunded();

        InvoiceResponse invoice = service.getForSalesManager(RETURN_INVOICE_ID);

        assertThat(invoice.type()).isEqualTo(InvoiceType.RETURN);
        assertThat(invoice.invoiceNumber()).startsWith("RET-").endsWith("-000003");
        assertThat(invoice.customerTaxId()).isEqualTo("12345678901");
        assertThat(invoice.lines()).hasSize(1);
        assertThat(invoice.lines().get(0).quantity()).isEqualTo(1);
        assertThat(invoice.lines().get(0).unitPrice()).isEqualByComparingTo("79.90");
        assertThat(invoice.totalAmount()).isEqualByComparingTo("79.90");
    }

    @Test
    void onlyTheOwnerDownloadsAReturnInvoice() {
        oneTeeWasRefunded();

        assertThat(service.returnPdfForCustomer(OWNER, ORDER_ID, RETURN_ID).fileName()).startsWith("RET-");
        assertThatThrownBy(() -> service.returnPdfForCustomer(OTHER_CUSTOMER, ORDER_ID, RETURN_ID))
                .isInstanceOf(NotFoundException.class);
    }

    /** The return id alone is not enough: it has to belong to the order in the address. */
    @Test
    void aReturnOfAnotherOrderIsNotFound() {
        oneTeeWasRefunded();
        long otherOrder = 43L;
        Order other = new Order(OWNER, new BigDecimal("10.00"), "Tuzla", "Tuzla", "1111", "MOCK-2");
        ReflectionTestUtils.setField(other, "id", otherOrder);
        given(orders.findById(otherOrder)).willReturn(Optional.of(other));

        assertThatThrownBy(() -> service.returnPdfForCustomer(OWNER, otherOrder, RETURN_ID))
                .isInstanceOf(NotFoundException.class);
    }

    private static String catchMessage(Runnable call) {
        try {
            call.run();
            return null;
        } catch (NotFoundException e) {
            return e.getMessage();
        }
    }
}
