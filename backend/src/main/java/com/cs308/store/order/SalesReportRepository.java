package com.cs308.store.order;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * The sums behind the revenue and profit/loss report (SCRUM-67, requirement 11), one row per day
 * in the store's time zone. Each row is {day as 'YYYY-MM-DD', amount, amount, count}.
 * Prices and costs come from the order lines, copied there at checkout, so a later price change,
 * discount or cost change never rewrites an old day.
 */
public interface SalesReportRepository extends Repository<Order, Long> {

    /**
     * Sales per day: what customers paid and what the sold items cost us. Cancelled orders are
     * left out, because cancelling gives the money and the stock back.
     * Row: {day, revenue, cost, number of orders}.
     */
    @Query(value = """
            SELECT to_char(CAST(o.created_at AT TIME ZONE :zone AS date), 'YYYY-MM-DD') AS day,
                   SUM(oi.unit_price * oi.quantity)                                  AS revenue,
                   SUM(oi.unit_cost * oi.quantity)                                   AS cost,
                   COUNT(DISTINCT o.id)                                              AS orders
            FROM orders o
            JOIN order_items oi ON oi.order_id = o.id
            WHERE o.status <> 'CANCELLED'
              AND o.created_at >= :start AND o.created_at < :end
            GROUP BY 1
            """, nativeQuery = true)
    List<Object[]> salesPerDay(@Param("start") Instant start, @Param("end") Instant end, @Param("zone") String zone);

    /**
     * Refunds per day (SCRUM-66): the money given back, on the day it was given back, and the cost
     * of the returned items, which are back in stock and so no longer a cost.
     * Row: {day, refunded amount, cost of the returned items, number of refunds}.
     */
    @Query(value = """
            SELECT to_char(CAST(r.refunded_at AT TIME ZONE :zone AS date), 'YYYY-MM-DD') AS day,
                   SUM(r.refund_amount)                                               AS refunds,
                   SUM(oi.unit_cost * r.quantity)                                     AS returned_cost,
                   COUNT(*)                                                           AS refunds_count
            FROM return_requests r
            JOIN order_items oi ON oi.id = r.order_item_id
            WHERE r.status = 'REFUNDED'
              AND r.refunded_at >= :start AND r.refunded_at < :end
            GROUP BY 1
            """, nativeQuery = true)
    List<Object[]> refundsPerDay(@Param("start") Instant start, @Param("end") Instant end, @Param("zone") String zone);
}
