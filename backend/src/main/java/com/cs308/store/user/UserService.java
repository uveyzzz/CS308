package com.cs308.store.user;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.NotFoundException;

@Service
public class UserService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository users, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    public User getById(long id) {
        return users.findById(id).orElseThrow(() -> new NotFoundException("User not found"));
    }

    /**
     * Inside a transaction, changes to the entity are saved automatically when the method ends.
     * If anything fails (a wrong password, a taken email), none of the changes are saved.
     */
    @Transactional
    public User updateProfile(long id, UpdateProfileRequest request) {
        User user = getById(id);
        if (request.fullName() != null) {
            user.setFullName(request.fullName().trim());
        }
        if (request.homeAddress() != null) {
            user.setHomeAddress(request.homeAddress());
        }
        if (request.billingAddress() != null) {
            user.setBillingAddress(request.billingAddress().isBlank() ? null : request.billingAddress());
        }
        if (request.taxId() != null) {
            String taxId = request.taxId().trim();
            user.setTaxId(taxId.isEmpty() ? null : taxId);
        }
        if (request.gender() != null) {
            user.setGender(Gender.fromRequest(request.gender()));
        }
        if (request.birthDate() != null) {
            user.setBirthDate(PastDate.Validator.parse(request.birthDate()));
        }
        if (request.email() != null) {
            changeEmail(user, User.normalizeEmail(request.email()), request.currentPassword());
        }
        return user;
    }

    /**
     * The login keeps working: the token carries the user id, not the email, and the next login
     * uses the new address with the same password. Sending the current email again is not a change.
     */
    private void changeEmail(User user, String email, String currentPassword) {
        if (email.equals(user.getEmail())) {
            return;
        }
        // Checked before the email is looked at, so nobody without the password can even learn
        // whether an address is taken.
        if (currentPassword == null || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw new FieldValidationException("currentPassword", "Current password is incorrect");
        }
        user.setEmail(email);
        try {
            // The UNIQUE column decides, so two users cannot both take an address at the same
            // moment (requirement 18). Flushing now brings the error here instead of at commit.
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException("This email is already registered");
        }
    }
}
