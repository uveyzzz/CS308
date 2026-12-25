package com.cs308.store.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.common.NotFoundException;

/** SCRUM-62: the sales manager changes prices and gives discounts. */
class SalesPricingServiceTest {

    private ProductPricingRepository products;
    private ApplicationEventPublisher events;
    private SalesPricingService service;

    @BeforeEach
    void setUp() {
        products = mock(ProductPricingRepository.class);
        events = mock(ApplicationEventPublisher.class);
        service = new SalesPricingService(products, events);
    }

    private static Product product(long id, String price, String rate, String finalPrice) {
        Product p = CatalogTestData.product(id, "product-" + id, price, finalPrice, 5);
        ReflectionTestUtils.setField(p, "discountRate", new BigDecimal(rate));
        return p;
    }

    @Test
    void listsEveryProductWithPriceDiscountAndFinalPrice() {
        given(products.findActiveWithCategory()).willReturn(List.of(product(1, "100.00", "20.00", "80.00")));

        List<SalesProductRow> rows = service.products();

        assertThat(rows).singleElement().satisfies(row -> {
            assertThat(row.id()).isEqualTo(1L);
            assertThat(row.categoryName()).isEqualTo("Tops");
            assertThat(row.price()).isEqualByComparingTo("100.00");
            assertThat(row.discountRate()).isEqualByComparingTo("20.00");
            assertThat(row.finalPrice()).isEqualByComparingTo("80.00");
            assertThat(row.totalStock()).isEqualTo(5);
        });
    }

    @Test
    void changesThePriceAndReturnsTheRecalculatedProduct() {
        given(products.updatePrice(1L, new BigDecimal("120.00"))).willReturn(1);
        given(products.findActiveByIds(List.of(1L))).willReturn(List.of(product(1, "120.00", "20.00", "96.00")));

        SalesProductRow row = service.changePrice(1L, new BigDecimal("120.00"));

        assertThat(row.price()).isEqualByComparingTo("120.00");
        assertThat(row.finalPrice()).isEqualByComparingTo("96.00");
    }

    @Test
    void changingThePriceOfAMissingProductIsNotFound() {
        given(products.updatePrice(9L, BigDecimal.TEN)).willReturn(0);

        assertThatThrownBy(() -> service.changePrice(9L, BigDecimal.TEN)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void discountsEverySelectedProductAndTellsTheWishlist() {
        given(products.findActiveByIds(Set.of(1L, 2L)))
                .willReturn(List.of(product(1, "100.00", "0.00", "100.00"), product(2, "50.00", "10.00", "45.00")))
                .willReturn(List.of(product(1, "100.00", "25.00", "75.00"), product(2, "50.00", "25.00", "37.50")));

        List<SalesProductRow> rows = service.applyDiscount(List.of(1L, 2L), new BigDecimal("25"));

        verify(products).updateDiscountRate(Set.of(1L, 2L), new BigDecimal("25"));
        assertThat(rows).extracting(SalesProductRow::finalPrice)
                .usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("75.00"), new BigDecimal("37.50"));

        ArgumentCaptor<ProductDiscountedEvent> event = ArgumentCaptor.forClass(ProductDiscountedEvent.class);
        verify(events, times(2)).publishEvent(event.capture());
        assertThat(event.getAllValues().get(0).productId()).isEqualTo(1L);
        assertThat(event.getAllValues().get(0).oldDiscountRate()).isEqualByComparingTo("0.00");
        assertThat(event.getAllValues().get(0).finalPrice()).isEqualByComparingTo("75.00");
    }

    @Test
    void removingOrLoweringADiscountSendsNoWishlistEmail() {
        given(products.findActiveByIds(Set.of(1L)))
                .willReturn(List.of(product(1, "100.00", "30.00", "70.00")))
                .willReturn(List.of(product(1, "100.00", "0.00", "100.00")));

        service.applyDiscount(List.of(1L), BigDecimal.ZERO);

        verify(products).updateDiscountRate(Set.of(1L), BigDecimal.ZERO);
        verify(events, never()).publishEvent(any(Object.class));
    }

    @Test
    void changesNothingWhenOneSelectedProductIsMissing() {
        given(products.findActiveByIds(Set.of(1L, 9L))).willReturn(List.of(product(1, "100.00", "0.00", "100.00")));

        assertThatThrownBy(() -> service.applyDiscount(List.of(1L, 9L), BigDecimal.TEN))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("9");
        verify(products, never()).updateDiscountRate(anyCollection(), any());
        verify(events, never()).publishEvent(any(Object.class));
    }
}
