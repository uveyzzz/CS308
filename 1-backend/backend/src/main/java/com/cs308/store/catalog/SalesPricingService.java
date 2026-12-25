package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.NotFoundException;

/**
 * Prices and discounts for sales managers (SCRUM-62, requirement 11). The discount is stored as a
 * rate on the product; the database turns it into final_price, which every customer page and the
 * checkout use, so nothing else has to change when a price or discount changes.
 */
@Service
public class SalesPricingService {

    private final ProductPricingRepository products;
    private final ApplicationEventPublisher events;

    public SalesPricingService(ProductPricingRepository products, ApplicationEventPublisher events) {
        this.products = products;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<SalesProductRow> products() {
        return products.findActiveWithCategory().stream().map(SalesProductRow::from).toList();
    }

    /** Sets a new price; the discount rate stays, so the discounted price follows the new price. */
    @Transactional
    public SalesProductRow changePrice(long productId, BigDecimal price) {
        if (products.updatePrice(productId, price) == 0) {
            throw new NotFoundException("Product not found");
        }
        return products.findActiveByIds(List.of(productId)).stream().findFirst().map(SalesProductRow::from)
                .orElseThrow(() -> new NotFoundException("Product not found"));
    }

    /**
     * Gives all selected products the same discount rate. Either all of them change or none: if one
     * id is not an active product, nothing is saved. Customers who saved a product in their wishlist
     * are told through ProductDiscountedEvent when its discount grows.
     */
    @Transactional
    public List<SalesProductRow> applyDiscount(List<Long> productIds, BigDecimal discountRate) {
        Set<Long> ids = new LinkedHashSet<>(productIds);
        Map<Long, BigDecimal> oldRates = products.findActiveByIds(ids).stream()
                .collect(Collectors.toMap(Product::getId, Product::getDiscountRate));
        for (Long id : ids) {
            if (!oldRates.containsKey(id)) {
                throw new NotFoundException("Product " + id + " not found");
            }
        }

        products.updateDiscountRate(ids, discountRate);
        List<Product> updated = products.findActiveByIds(ids);

        Map<Long, Product> byId = updated.stream().collect(Collectors.toMap(Product::getId, Function.identity()));
        for (Long id : ids) {
            BigDecimal oldRate = oldRates.get(id);
            if (discountRate.compareTo(oldRate) > 0) {
                Product p = byId.get(id);
                events.publishEvent(new ProductDiscountedEvent(p.getId(), p.getName(), p.getSlug(), oldRate,
                        p.getDiscountRate(), p.getPrice(), p.getFinalPrice()));
            }
        }
        return updated.stream().map(SalesProductRow::from).toList();
    }
}
