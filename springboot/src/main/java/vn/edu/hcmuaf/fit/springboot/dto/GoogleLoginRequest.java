package vn.edu.hcmuaf.fit.springboot.dto;

import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class GoogleLoginRequest {
    /** Google ID Token; kept for clients using Google Identity Services. */
    private String idToken;

    /** Google OAuth access token, verified by fetching the profile from Google. */
    private String accessToken;
}