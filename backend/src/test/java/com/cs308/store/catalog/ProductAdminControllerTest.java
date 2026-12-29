package com.cs308.store.catalog;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.common.ConflictException;
import com.cs308.store.config.SecurityConfig;
import com.cs308.store.user.Role;

/** SCRUM-65: who may manage the catalog, and the JSON the admin pages send and read. */
@WebMvcTest(ProductAdminController.class)
@Import(SecurityConfig.class)
@MockitoBean(types = JwtService.class)
class ProductAdminControllerTest {

    private static final String PRODUCTS = "/api/admin/products";
    private static final String CATEGORIES = "/api/admin/products/categories";

    private static final String VALID_PRODUCT = """
            {"categoryId": 3, "name": "Linen Shirt", "price": 899.90,
             "description": "Light linen shirt", "model": "LS-1", "serialNumber": "SN-1001",
             "warrantyStatus": "2 years", "distributorName": "Acme Textiles",
             "variants": [{"size": "M", "color": "Black", "stock": 10}]}
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProductAdminService service;

    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(2L, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    @Test
    void productManagerSeesRemovedProductsToo() throws Exception {
        given(service.products()).willReturn(List.of(new AdminProductRow(5L, "Basic Tee", "basic-tee", 3L, "Tops",
                new BigDecimal("250.00"), new BigDecimal("200.00"), false, 12)));

        mockMvc.perform(get(PRODUCTS).with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(5))
                .andExpect(jsonPath("$[0].categoryName").value("Tops"))
                .andExpect(jsonPath("$[0].active").value(false))
                .andExpect(jsonPath("$[0].totalStock").value(12));
    }

    @Test
    void productManagerAddsAProduct() throws Exception {
        given(service.addProduct(any())).willReturn(new CreatedResponse(42L, "linen-shirt"));

        mockMvc.perform(post(PRODUCTS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content(VALID_PRODUCT))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.slug").value("linen-shirt"));
    }

    @Test
    void aProductWithoutVariantsOrWithNegativeStockIsRefused() throws Exception {
        String noVariants = VALID_PRODUCT.replace("[{\"size\": \"M\", \"color\": \"Black\", \"stock\": 10}]", "[]");
        String negative = VALID_PRODUCT.replace("\"stock\": 10", "\"stock\": -1");

        mockMvc.perform(post(PRODUCTS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content(noVariants))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post(PRODUCTS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content(negative))
                .andExpect(status().isBadRequest());
        verify(service, never()).addProduct(any());
    }

    @Test
    void aDangerousImageAddressIsRefusedUnderItsField() throws Exception {
        String bad = VALID_PRODUCT.replace("\"price\": 899.90,", "\"price\": 899.90, \"mainImageUrl\": \"javascript:alert(1)\",");

        mockMvc.perform(post(PRODUCTS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content(bad))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.mainImageUrl")
                        .value("Use an https:// address or a path under /images/products/"));
        verify(service, never()).addProduct(any());
    }

    @Test
    void anHttpsImageAddressIsAccepted() throws Exception {
        given(service.addProduct(any())).willReturn(new CreatedResponse(42L, "linen-shirt"));
        String good = VALID_PRODUCT.replace("\"price\": 899.90,",
                "\"price\": 899.90, \"mainImageUrl\": \"https://cdn.example.com/linen.jpg\",");

        mockMvc.perform(post(PRODUCTS).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content(good))
                .andExpect(status().isCreated());
    }

    @Test
    void productManagerRemovesAProduct() throws Exception {
        mockMvc.perform(delete(PRODUCTS + "/5").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isNoContent());
        verify(service).removeProduct(5L);
    }

    @Test
    void productManagerAddsACategory() throws Exception {
        given(service.addCategory(any())).willReturn(new CreatedResponse(9L, "kids"));

        mockMvc.perform(post(CATEGORIES).with(loggedIn(Role.PRODUCT_MANAGER))
                .contentType(MediaType.APPLICATION_JSON).content("{\"name\": \"Kids\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.slug").value("kids"));
    }

    @Test
    void aCategoryThatStillHasProductsGives409() throws Exception {
        willThrow(new ConflictException("This category still has products. Remove them first"))
                .given(service).removeCategory(3L);

        mockMvc.perform(delete(CATEGORIES + "/3").with(loggedIn(Role.PRODUCT_MANAGER)))
                .andExpect(status().isConflict());
    }

    @Test
    void otherRolesCannotManageTheCatalog() throws Exception {
        for (Role role : List.of(Role.CUSTOMER, Role.SALES_MANAGER, Role.SUPPORT_AGENT)) {
            mockMvc.perform(get(PRODUCTS).with(loggedIn(role))).andExpect(status().isForbidden());
            mockMvc.perform(post(PRODUCTS).with(loggedIn(role))
                    .contentType(MediaType.APPLICATION_JSON).content(VALID_PRODUCT))
                    .andExpect(status().isForbidden());
            mockMvc.perform(delete(CATEGORIES + "/3").with(loggedIn(role))).andExpect(status().isForbidden());
        }
        verify(service, never()).addProduct(any());
    }

    @Test
    void guestsMustLogIn() throws Exception {
        mockMvc.perform(get(PRODUCTS)).andExpect(status().isUnauthorized());
    }
}
