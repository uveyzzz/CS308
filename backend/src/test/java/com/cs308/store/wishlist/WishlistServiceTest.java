package com.cs308.store.wishlist;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.catalog.Product;
import com.cs308.store.catalog.ProductRepository;
import com.cs308.store.catalog.ProductSummary;
import com.cs308.store.common.NotFoundException;

class WishlistServiceTest {

    private static final long USER_ID = 7L;

    private final WishlistItemRepository wishlistItems = mock(WishlistItemRepository.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final WishlistService wishlistService = new WishlistService(wishlistItems, products);

    private static Product product(long id, String name, int stock) {
        Product product = new Product(null, name, "slug-" + id, new BigDecimal("50.00"), new BigDecimal("20.00"),
                "/" + id + ".jpg");
        ReflectionTestUtils.setField(product, "id", id);
        // The database calculates these two.
        ReflectionTestUtils.setField(product, "finalPrice", new BigDecimal("40.00"));
        ReflectionTestUtils.setField(product, "totalStock", stock);
        return product;
    }

    @Test
    void returnsTheSavedProductsAsCardsInTheRepositorysOrder() {
        given(wishlistItems.findProducts(USER_ID))
                .willReturn(List.of(product(2, "Linen Shirt", 9), product(1, "Tote Bag", 0)));

        List<ProductSummary> wishlist = wishlistService.get(USER_ID);

        assertThat(wishlist).extracting(ProductSummary::name).containsExactly("Linen Shirt", "Tote Bag");
        assertThat(wishlist.get(0).discountedPrice()).isEqualByComparingTo("40.00");
        assertThat(wishlist.get(0).imageUrl()).isEqualTo("/2.jpg");
        assertThat(wishlist.get(1).stock()).isZero();
    }

    @Test
    void savesAProductForTheCustomer() {
        given(products.existsByIdAndActiveTrue(5L)).willReturn(true);

        wishlistService.add(USER_ID, 5);

        verify(wishlistItems).addIfMissing(USER_ID, 5L);
    }

    @Test
    void anUnknownOrRemovedProductCannotBeSaved() {
        given(products.existsByIdAndActiveTrue(99L)).willReturn(false);

        assertThatThrownBy(() -> wishlistService.add(USER_ID, 99)).isInstanceOf(NotFoundException.class);

        verify(wishlistItems, never()).addIfMissing(any(), any());
    }

    /** A product removed from the shop must still be removable, so it is not looked up first. */
    @Test
    void removesAProductWithoutCheckingThatItIsStillSold() {
        wishlistService.remove(USER_ID, 5);

        verify(wishlistItems).remove(USER_ID, 5L);
        verify(products, never()).existsByIdAndActiveTrue(any());
    }
}
