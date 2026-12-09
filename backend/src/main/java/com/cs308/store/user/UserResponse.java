package com.cs308.store.user;

import java.time.LocalDate;

/**
 * What the API shows about a user. The password hash is never part of it. The profile fields
 * (tax ID, addresses, gender, birth date) are only ever sent to the user they belong to:
 * /api/me and login always answer about the token's own user.
 */
public record UserResponse(Long id, String fullName, String email, Role role, String homeAddress,
        String billingAddress, String taxId, Gender gender, LocalDate birthDate) {

    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getFullName(), user.getEmail(), user.getRole(),
                user.getHomeAddress(), user.getBillingAddress(), user.getTaxId(), user.getGender(),
                user.getBirthDate());
    }
}
