package com.cs308.store.catalog;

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
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.NotFoundException;

/** SCRUM-65: adding and removing products and categories. */
class ProductAdminServiceTest {

    private ProductAdminRepository products;
    private CategoryAdminRepository categories;
    private ProductDetailsRepository details;
    private ProductVariantRepository variants;
    private ProductAdminService service;

    private Category tops;

    @BeforeEach
    void setUp() {
        products = mock(ProductAdminRepository.class);
        categories = mock(CategoryAdminRepository.class);
        details = mock(ProductDetailsRepository.class);
        variants = mock(ProductVariantRepository.class);
        service = new ProductAdminService(products, categories, details, variants);

        tops = new Category("Tops", "women-tops", null);
        ReflectionTestUtils.setField(tops, "id", 3L);
        given(categories.findById(3L)).willReturn(Optional.of(tops));
        // save() hands back the product with the id the database gave it.
        given(products.save(any(Product.class))).willAnswer(call -> {
            Product p = call.getArgument(0);
            ReflectionTestUtils.setField(p, "id", 42L);
            return p;
        });
    }

    private static NewProductRequest request(List<NewProductRequest.NewVariant> variantList) {
        return new NewProductRequest(3L, " Linen Shirt ", new BigDecimal("899.90"), "", "Light linen shirt",
                "LS-1", "SN-1001", "100% linen", null, "Regular", "2 years", "Acme Textiles", null, variantList);
    }

    private static NewProductRequest.NewVariant variant(String size, String color, int stock) {
        return new NewProductRequest.NewVariant(size, color, stock);
    }

    @Test
    void addsTheProductWithItsDetailsAndVariants() {
        CreatedResponse created = service.addProduct(request(List.of(variant("M", "Black", 10), variant("L", "Navy Blue", 0))));

        assertThat(created.id()).isEqualTo(42L);
        assertThat(created.slug()).isEqualTo("linen-shirt");

        ArgumentCaptor<Product> product = ArgumentCaptor.forClass(Product.class);
        verify(products).save(product.capture());
        assertThat(product.getValue().getName()).isEqualTo("Linen Shirt");
        assertThat(product.getValue().getDiscountRate()).isEqualByComparingTo("0");
        assertThat(product.getValue().getMainImageUrl()).isNull();
        assertThat(product.getValue().isActive()).isTrue();

        ArgumentCaptor<ProductDetails> saved = ArgumentCaptor.forClass(ProductDetails.class);
        verify(details).save(saved.capture());
        assertThat(saved.getValue().getProductId()).isEqualTo(42L);
        assertThat(saved.getValue().getMaterial()).isEqualTo("100% linen");
        assertThat(saved.getValue().getCareInstructions()).isNull();

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ProductVariant>> savedVariants = ArgumentCaptor.forClass(List.class);
        verify(variants).saveAll(savedVariants.capture());
        assertThat(savedVariants.getValue()).extracting(ProductVariant::getSku)
                .containsExactly("P42-M-BLACK", "P42-L-NAVY-BLUE");
        assertThat(savedVariants.getValue()).extracting(ProductVariant::getStockQuantity).containsExactly(10, 0);
    }

    @Test
    void aSecondProductWithTheSameNameGetsAnotherSlug() {
        given(products.existsBySlug("linen-shirt")).willReturn(true);

        assertThat(service.addProduct(request(List.of(variant("M", "Black", 1)))).slug()).isEqualTo("linen-shirt-2");
    }

    @Test
    void aRemovedCategoryCannotTakeNewProducts() {
        tops.deactivate();

        assertThatThrownBy(() -> service.addProduct(request(List.of(variant("M", "Black", 1)))))
                .isInstanceOf(FieldValidationException.class)
                .hasMessageContaining("active category");
        verify(products, never()).save(any());
    }

    @Test
    void aUsedSerialNumberIsRefused() {
        given(details.existsBySerialNumber("SN-1001")).willReturn(true);

        assertThatThrownBy(() -> service.addProduct(request(List.of(variant("M", "Black", 1)))))
                .isInstanceOf(FieldValidationException.class)
                .hasMessageContaining("serial number");
        verify(products, never()).save(any());
    }

    @Test
    void theSameSizeAndColourTwiceIsRefused() {
        var twice = List.of(variant("M", "Black", 1), variant(" m ", "black", 2));

        assertThatThrownBy(() -> service.addProduct(request(twice)))
                .isInstanceOf(FieldValidationException.class)
                .hasMessageContaining("different");
        verify(products, never()).save(any());
    }

    @Test
    void removingAProductOnlyMakesItInactive() {
        Product product = new Product(tops, "Basic Tee", "basic-tee", new BigDecimal("250"), BigDecimal.ZERO, null);
        given(products.findById(5L)).willReturn(Optional.of(product));

        service.removeProduct(5L);

        assertThat(product.isActive()).isFalse();
    }

    @Test
    void removingAMissingProductIsNotFound() {
        given(products.findById(99L)).willReturn(Optional.empty());

        assertThatThrownBy(() -> service.removeProduct(99L)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void aSubcategoryGetsItsParentsSlugInFront() {
        given(categories.save(any(Category.class))).willAnswer(call -> call.getArgument(0));

        CreatedResponse created = service.addCategory(new NewCategoryRequest("Linen Shirts", "Summer", 3L));

        assertThat(created.slug()).isEqualTo("women-tops-linen-shirts");
    }

    @Test
    void aTopLevelCategoryNeedsNoParent() {
        given(categories.save(any(Category.class))).willAnswer(call -> call.getArgument(0));

        assertThat(service.addCategory(new NewCategoryRequest("Kids", null, null)).slug()).isEqualTo("kids");
    }

    @Test
    void aNameAlreadyUsedUnderTheSameParentIsRefused() {
        given(categories.nameTaken("Dresses", 3L)).willReturn(true);

        assertThatThrownBy(() -> service.addCategory(new NewCategoryRequest("Dresses", null, 3L)))
                .isInstanceOf(FieldValidationException.class);
        verify(categories, never()).save(any());
    }

    @Test
    void anEmptyCategoryIsRemoved() {
        service.removeCategory(3L);

        assertThat(tops.isActive()).isFalse();
    }

    @Test
    void aCategoryWithProductsIsNotRemoved() {
        given(products.existsByCategoryIdAndActiveTrue(3L)).willReturn(true);

        assertThatThrownBy(() -> service.removeCategory(3L)).isInstanceOf(ConflictException.class);
        assertThat(tops.isActive()).isTrue();
    }

    @Test
    void aCategoryWithSubcategoriesIsNotRemoved() {
        given(categories.existsByParentIdAndActiveTrue(3L)).willReturn(true);

        assertThatThrownBy(() -> service.removeCategory(3L)).isInstanceOf(ConflictException.class);
        assertThat(tops.isActive()).isTrue();
    }

    @Test
    void skuIsCutToTheColumnSize() {
        String sku = ProductAdminService.sku(1L, variant("XXL", "c".repeat(60), 1));

        assertThat(sku).hasSize(50).startsWith("P1-XXL-");
    }
}
