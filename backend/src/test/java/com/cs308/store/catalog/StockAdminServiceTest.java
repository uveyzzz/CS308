package com.cs308.store.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;

/** SCRUM-70: the product manager sets a variant's stock, without overwriting an order placed meanwhile. */
class StockAdminServiceTest {

    private ProductVariantRepository variants;
    private StockAdminService service;

    @BeforeEach
    void setUp() {
        variants = mock(ProductVariantRepository.class);
        service = new StockAdminService(variants);
    }

    @Test
    void listsTheStockRowsFromTheRepository() {
        List<StockRow> rows = List.of(new StockRow(5L, "Basic Tee", true, 7L, "M", "Black", "P5-M-BLACK", 3));
        given(variants.findStockRows()).willReturn(rows);

        assertThat(service.stock()).isEqualTo(rows);
    }

    @Test
    void setsTheStockWhenItIsStillTheValueTheManagerSaw() {
        given(variants.setStockIfUnchanged(7L, 3, 20)).willReturn(1);

        StockChangeResponse response = service.changeStock(7L, new StockChangeRequest(20, 3));

        assertThat(response).isEqualTo(new StockChangeResponse(7L, 20));
    }

    @Test
    void settingTheStockToZeroIsAllowed() {
        given(variants.setStockIfUnchanged(7L, 3, 0)).willReturn(1);

        assertThat(service.changeStock(7L, new StockChangeRequest(0, 3)).stock()).isZero();
    }

    @Test
    void refusesWithTheCurrentValueWhenAnOrderChangedTheStockMeanwhile() {
        // The manager saw 3, but a customer bought one in the meantime: 2 are left.
        given(variants.setStockIfUnchanged(7L, 3, 20)).willReturn(0);
        given(variants.findStockQuantity(7L)).willReturn(Optional.of(2));

        assertThatThrownBy(() -> service.changeStock(7L, new StockChangeRequest(20, 3)))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("changed to 2");
    }

    @Test
    void anUnknownVariantIsNotFound() {
        given(variants.setStockIfUnchanged(99L, 3, 20)).willReturn(0);
        given(variants.findStockQuantity(99L)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service.changeStock(99L, new StockChangeRequest(20, 3)))
                .isInstanceOf(NotFoundException.class);
    }
}
