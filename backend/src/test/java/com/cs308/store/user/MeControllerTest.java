package com.cs308.store.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.cs308.store.auth.JwtService;
import com.cs308.store.config.SecurityConfig;

/** Uses the real UserService, so these tests see what actually happens to the User object. */
@WebMvcTest(MeController.class)
@Import({ SecurityConfig.class, UserService.class })
@MockitoBean(types = JwtService.class)
class MeControllerTest {

    private static final long USER_ID = 7L;
    private static final String PASSWORD = "current-password";
    // Strength 4 keeps the tests fast; the real encoder reads the strength from the hash.
    private static final String PASSWORD_HASH = new BCryptPasswordEncoder(4).encode(PASSWORD);

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private UserRepository users;

    private User existingUser(Role role) {
        User user = new User("Ada Lovelace", "ada@example.com", PASSWORD_HASH, role, "Istanbul");
        ReflectionTestUtils.setField(user, "id", USER_ID);
        given(users.findById(USER_ID)).willReturn(Optional.of(user));
        return user;
    }

    /** Logs in the same way JwtAuthenticationFilter does: the principal is the user id. */
    private static RequestPostProcessor loggedIn(Role role) {
        return authentication(new UsernamePasswordAuthenticationToken(USER_ID, null,
                List.of(new SimpleGrantedAuthority(role.authority()))));
    }

    private ResultActions patchProfile(Role role, String body) throws Exception {
        return mockMvc.perform(patch("/api/me").with(loggedIn(role))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Test
    void withoutTokenReturns401() throws Exception {
        mockMvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/me").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsTheProfileOfRequirement14() throws Exception {
        existingUser(Role.CUSTOMER);

        mockMvc.perform(get("/api/me").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(USER_ID))
                .andExpect(jsonPath("$.fullName").value("Ada Lovelace"))
                .andExpect(jsonPath("$.email").value("ada@example.com"))
                .andExpect(jsonPath("$.homeAddress").value("Istanbul"));
    }

    @Test
    void neverReturnsThePasswordHash() throws Exception {
        existingUser(Role.CUSTOMER);

        mockMvc.perform(get("/api/me").with(loggedIn(Role.CUSTOMER)))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @ParameterizedTest
    @EnumSource(Role.class)
    void returnsTheRoleOfTheLoggedInUser(Role role) throws Exception {
        existingUser(role);

        mockMvc.perform(get("/api/me").with(loggedIn(role)))
                .andExpect(jsonPath("$.role").value(role.name()));
    }

    @Test
    void updatesNameAndAddress() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"fullName": "  Ada King  ", "homeAddress": "Ankara"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Ada King"));

        assertThat(user.getFullName()).isEqualTo("Ada King");
        assertThat(user.getHomeAddress()).isEqualTo("Ankara");
    }

    @Test
    void leftOutFieldsKeepTheirValue() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"homeAddress": "Ankara"}
                """)
                .andExpect(status().isOk());

        assertThat(user.getFullName()).isEqualTo("Ada Lovelace");
    }

    // The acceptance criterion of SCRUM-11.
    @Test
    void customerCannotChangeTheirOwnRole() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"fullName": "Ada", "role": "SALES_MANAGER"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("CUSTOMER"));

        assertThat(user.getRole()).isEqualTo(Role.CUSTOMER);
    }

    @Test
    void savesAndReturnsTheTaxId() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"taxId": " 12345678901 "}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.taxId").value("12345678901"));

        assertThat(user.getTaxId()).isEqualTo("12345678901");
    }

    @Test
    void anEmptyTaxIdRemovesIt() throws Exception {
        User user = existingUser(Role.CUSTOMER);
        user.setTaxId("1234567890");

        patchProfile(Role.CUSTOMER, """
                {"taxId": ""}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.taxId").doesNotExist());

        assertThat(user.getTaxId()).isNull();
    }

    @Test
    void leavingOutTheTaxIdKeepsIt() throws Exception {
        User user = existingUser(Role.CUSTOMER);
        user.setTaxId("1234567890");

        patchProfile(Role.CUSTOMER, """
                {"homeAddress": "Ankara"}
                """)
                .andExpect(status().isOk());

        assertThat(user.getTaxId()).isEqualTo("1234567890");
    }

    @ParameterizedTest
    @ValueSource(strings = { "123", "123456789012", "12345abcde", "12 345 678 90" })
    void aTaxIdThatIsNot10Or11DigitsReturns400(String taxId) throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, "{\"taxId\": \"" + taxId + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.taxId").exists());

        assertThat(user.getTaxId()).isNull();
    }

    // SCRUM-52: every profile field of requirement 14.
    @Test
    void returnsEveryProfileField() throws Exception {
        User user = existingUser(Role.CUSTOMER);
        user.setBillingAddress("Kadikoy, Istanbul");
        user.setTaxId("12345678901");
        user.setGender(Gender.FEMALE);
        user.setBirthDate(LocalDate.of(2003, 5, 14));

        mockMvc.perform(get("/api/me").with(loggedIn(Role.CUSTOMER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.billingAddress").value("Kadikoy, Istanbul"))
                .andExpect(jsonPath("$.taxId").value("12345678901"))
                .andExpect(jsonPath("$.gender").value("FEMALE"))
                .andExpect(jsonPath("$.birthDate").value("2003-05-14"));
    }

    @Test
    void savesBillingAddressGenderAndBirthDate() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"billingAddress": "Kadikoy, Istanbul", "gender": "PREFER_NOT_TO_SAY", "birthDate": "2003-05-14"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.billingAddress").value("Kadikoy, Istanbul"))
                .andExpect(jsonPath("$.gender").value("PREFER_NOT_TO_SAY"))
                .andExpect(jsonPath("$.birthDate").value("2003-05-14"));

        assertThat(user.getBillingAddress()).isEqualTo("Kadikoy, Istanbul");
        assertThat(user.getGender()).isEqualTo(Gender.PREFER_NOT_TO_SAY);
        assertThat(user.getBirthDate()).isEqualTo(LocalDate.of(2003, 5, 14));
    }

    @Test
    void emptyValuesRemoveBillingAddressGenderAndBirthDate() throws Exception {
        User user = existingUser(Role.CUSTOMER);
        user.setBillingAddress("Kadikoy, Istanbul");
        user.setGender(Gender.MALE);
        user.setBirthDate(LocalDate.of(2003, 5, 14));

        patchProfile(Role.CUSTOMER, """
                {"billingAddress": "", "gender": "", "birthDate": ""}
                """)
                .andExpect(status().isOk());

        assertThat(user.getBillingAddress()).isNull();
        assertThat(user.getGender()).isNull();
        assertThat(user.getBirthDate()).isNull();
    }

    @Test
    void anUnknownGenderReturns400() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"gender": "UNKNOWN"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.gender").exists());

        assertThat(user.getGender()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = { "2999-01-01", "1899-12-31", "14.05.2003", "not a date" })
    void aBirthDateThatIsNotAPastDateReturns400(String birthDate) throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, "{\"birthDate\": \"" + birthDate + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.birthDate").exists());

        assertThat(user.getBirthDate()).isNull();
    }

    @Test
    void todayIsNotAValidBirthDate() throws Exception {
        existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, "{\"birthDate\": \"" + LocalDate.now() + "\"}")
                .andExpect(status().isBadRequest());
    }

    // SCRUM-52: changing the email address.
    @Test
    void changesTheEmailWithTheCurrentPassword() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"email": "Ada.King@Example.com", "currentPassword": "current-password"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("ada.king@example.com"));

        assertThat(user.getEmail()).isEqualTo("ada.king@example.com");
        verify(users).saveAndFlush(user);
    }

    @ParameterizedTest
    @ValueSource(strings = { "", "wrong-password" })
    void aMissingOrWrongPasswordKeepsTheEmail(String password) throws Exception {
        User user = existingUser(Role.CUSTOMER);
        String body = password.isEmpty()
                ? "{\"email\": \"ada.king@example.com\"}"
                : "{\"email\": \"ada.king@example.com\", \"currentPassword\": \"" + password + "\"}";

        // 400, not 401: the frontend ends the session on any 401.
        patchProfile(Role.CUSTOMER, body)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.currentPassword").value("Current password is incorrect"));

        assertThat(user.getEmail()).isEqualTo("ada@example.com");
        verify(users, never()).saveAndFlush(any());
    }

    @Test
    void anEmailThatIsAlreadyTakenReturns409() throws Exception {
        existingUser(Role.CUSTOMER);
        given(users.saveAndFlush(any(User.class))).willThrow(new DataIntegrityViolationException("duplicate"));

        patchProfile(Role.CUSTOMER, """
                {"email": "taken@example.com", "currentPassword": "current-password"}
                """)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("This email is already registered"));
    }

    @Test
    void withoutThePasswordNobodyLearnsWhetherAnEmailIsTaken() throws Exception {
        existingUser(Role.CUSTOMER);
        given(users.saveAndFlush(any(User.class))).willThrow(new DataIntegrityViolationException("duplicate"));

        patchProfile(Role.CUSTOMER, """
                {"email": "taken@example.com", "currentPassword": "wrong-password"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.currentPassword").exists());
    }

    @Test
    void sendingTheSameEmailAgainNeedsNoPassword() throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"email": "ADA@example.com", "fullName": "Ada King"}
                """)
                .andExpect(status().isOk());

        assertThat(user.getEmail()).isEqualTo("ada@example.com");
        assertThat(user.getFullName()).isEqualTo("Ada King");
        verify(users, never()).saveAndFlush(any());
    }

    @ParameterizedTest
    @ValueSource(strings = { "not-an-email", "   " })
    void anInvalidEmailReturns400(String email) throws Exception {
        User user = existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, "{\"email\": \"" + email + "\", \"currentPassword\": \"current-password\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.email").exists());

        assertThat(user.getEmail()).isEqualTo("ada@example.com");
    }

    @Test
    void blankNameReturns400() throws Exception {
        existingUser(Role.CUSTOMER);

        patchProfile(Role.CUSTOMER, """
                {"fullName": "   "}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.fullName").exists());
    }
}
