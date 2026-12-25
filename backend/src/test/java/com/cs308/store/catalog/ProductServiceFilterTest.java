package com.cs308.store.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

class ProductServiceFilterTest {

    @Test
    void allFiltersAreCombined() {
        ProductRepository products = mock(ProductRepository.class);
        CategoryService categories = mock(CategoryService.class);
        ProductService service = new ProductService(products, mock(ProductDetailsRepository.class),
                mock(ProductVariantRepository.class), categories);
        given(categories.subtreeIds("women")).willReturn(Set.of(1L));
        given(products.filter(any(), org.mockito.ArgumentMatchers.anyBoolean(), any(),
                org.mockito.ArgumentMatchers.anyBoolean(), any(), org.mockito.ArgumentMatchers.anyBoolean(), any(),
                any(), any(), any(Pageable.class))).willReturn(new PageImpl<>(List.of()));

        service.list(0, 12, "women", ProductSort.PRICE_ASC, "Jacket",
                ProductFilters.of(List.of("M"), List.of("Navy"), "100", "abc"));

        verify(products).filter("%jacket%", false, Set.of(1L), false, List.of("M"), false, List.of("Navy"),
                new BigDecimal("100"), new BigDecimal("9999999999.99"),
                ProductService.pageRequest(0, 12, ProductSort.PRICE_ASC));
    }

    @Test
    void negativeAndBlankValuesAreIgnored() {
        assertThat(ProductFilters.of(List.of(" "), null, "-5", "").isEmpty()).isTrue();
    }
}
