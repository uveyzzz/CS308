package com.cs308.store.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * PATCH /api/me (requirement 14, SCRUM-52). A field left out of the request (or null) keeps its
 * current value. For the optional fields (homeAddress, billingAddress, taxId, gender, birthDate)
 * an empty value removes it. There is deliberately no role field: nobody can change a role through
 * the API, and the JSON parser ignores unknown fields.
 *
 * taxId: 10 digits (a company's tax number) or 11 digits (a Turkish ID number).
 * email: changing it needs currentPassword, so a stolen token alone cannot take over the account.
 */
public record UpdateProfileRequest(
        @Size(max = 100) @Pattern(regexp = ".*\\S.*", message = "must not be blank") String fullName,
        @Size(max = 255) @Email @Pattern(regexp = ".*\\S.*", message = "must not be blank") String email,
        String currentPassword,
        @Size(max = 500) String homeAddress,
        @Size(max = 500) String billingAddress,
        @Pattern(regexp = "\\s*(\\d{10,11})?\\s*", message = "must be 10 or 11 digits") String taxId,
        @Pattern(regexp = Gender.PATTERN, message = "must be FEMALE, MALE, OTHER or PREFER_NOT_TO_SAY") String gender,
        @PastDate String birthDate) {

    /** A record's default toString prints every field; this one hides the password. */
    @Override
    public String toString() {
        return "UpdateProfileRequest[fullName=" + fullName + ", email=" + email + ", currentPassword=****"
                + ", homeAddress=" + homeAddress + ", billingAddress=" + billingAddress + ", taxId=****"
                + ", gender=" + gender + ", birthDate=" + birthDate + "]";
    }
}
