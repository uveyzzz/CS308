package com.cs308.store.order;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.PageResponse;

/** The customer's side of orders: their order history with the status of each order (requirement 3). */
@Service
public class OrderHistoryService {

    static final int MAX_PAGE_SIZE = 50;

    /** Newest first. The id breaks ties, so two orders placed in the same instant keep a fixed order. */
    static final Sort NEWEST_FIRST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));

    private final OrderRepository orders;
    private final OrderItemRepository orderItems;
    private final InvoiceRepository invoices;
    private final ReturnRequestRepository returns;

    public OrderHistoryService(OrderRepository orders, OrderItemRepository orderItems, InvoiceRepository invoices,
            ReturnRequestRepository returns) {
        this.orders = orders;
        this.orderItems = orderItems;
        this.invoices = invoices;
        this.returns = returns;
    }

    /**
     * One page of the orders of userId, newest first, each with its invoice number. The lines,
     * invoices and returns of the whole page are loaded in one query each instead of one query per order.
     *
     * @param userId always the id from the token, so a customer can only see their own orders
     */
    @Transactional(readOnly = true)
    public PageResponse<OrderSummary> mine(long userId, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                NEWEST_FIRST);
        Page<Order> result = orders.findByUserId(userId, pageable);

        List<Long> orderIds = result.getContent().stream().map(Order::getId).toList();
        if (orderIds.isEmpty()) {
            return PageResponse.from(result, order -> OrderSummary.from(order, null, List.of(), Map.of()));
        }
        List<OrderItem> lines = orderItems.findByOrderIdInOrderByIdAsc(orderIds);
        Map<Long, List<OrderItem>> linesByOrder = lines.stream()
                .collect(Collectors.groupingBy(OrderItem::getOrderId));
        Map<Long, Invoice> invoiceByOrder = invoices.findByOrderIdIn(orderIds).stream()
                .collect(Collectors.toMap(Invoice::getOrderId, Function.identity()));
        Map<Long, List<ReturnSummary>> returnsByItem = returnsByItem(lines);

        return PageResponse.from(result, order -> OrderSummary.from(order, invoiceByOrder.get(order.getId()),
                linesByOrder.getOrDefault(order.getId(), List.of()), returnsByItem));
    }

    /** The returns of the given order lines (SCRUM-66), refunded ones with their invoice number (SCRUM-76). */
    private Map<Long, List<ReturnSummary>> returnsByItem(List<OrderItem> lines) {
        List<ReturnRequest> requests = returns
                .findByOrderItemIdInOrderByIdAsc(lines.stream().map(OrderItem::getId).toList());
        if (requests.isEmpty()) {
            return Map.of();
        }
        Map<Long, String> numberByReturn = invoices
                .findByReturnRequestIdIn(requests.stream().map(ReturnRequest::getId).toList()).stream()
                .collect(Collectors.toMap(Invoice::getReturnRequestId, Invoice::getInvoiceNumber));
        return requests.stream()
                .map(request -> ReturnSummary.from(request, numberByReturn.get(request.getId())))
                .collect(Collectors.groupingBy(ReturnSummary::orderItemId));
    }
}
