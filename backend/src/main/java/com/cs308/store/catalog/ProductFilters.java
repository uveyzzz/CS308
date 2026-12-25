package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.List;


public record ProductFilters(List<String> sizes, List<String> colors, BigDecimal minPrice, BigDecimal maxPrice) {

    public static final ProductFilters NONE = new ProductFilters(List.of(), List.of(), null, null);

    static ProductFilters of(List<String> sizes, List<String> colors, String minPrice, String maxPrice) {
        return new ProductFilters(clean(sizes), clean(colors), price(minPrice), price(maxPrice));
    }

    boolean isEmpty() {
        return sizes.isEmpty() && colors.isEmpty() && minPrice == null && maxPrice == null;
    }

    private static List<String> clean(List<String> values) {
        return values == null ? List.of()
                : values.stream().map(String::trim).filter(v -> !v.isEmpty()).distinct().toList();
    }

    private static BigDecimal price(String value) {
        if (value == null) {
            return null;
        }
        try {
            BigDecimal number = new BigDecimal(value.trim());
            return number.signum() < 0 ? null : number;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
