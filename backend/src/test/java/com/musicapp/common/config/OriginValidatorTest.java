package com.musicapp.common.config;

import com.musicapp.auth.controller.AuthController;
import com.musicapp.auth.security.JwtAuthenticationFilter;
import com.musicapp.auth.service.AuthService;
import com.musicapp.auth.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OriginValidatorTest {

    @Test
    void productionMode_allowsOnlyExplicitOriginsAndRejectsPrivateLanAndWildcards() {
        OriginValidator validator = new OriginValidator(
                "http://localhost:5173, http://localhost:4173, *",
                false,
                true // must remain ignored when dev profile is inactive
        );

        assertThat(validator.isPrivateLanAllowed()).isFalse();
        assertThat(validator.isAllowedOrigin("http://localhost:5173")).isTrue();
        assertThat(validator.isAllowedOrigin("http://localhost:4173")).isTrue();
        assertThat(validator.isAllowedOrigin("http://192.168.1.84:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("http://10.0.0.15:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("http://172.16.0.5:4173")).isFalse();
        assertThat(validator.isAllowedOrigin("*")).isFalse();
        assertThat(validator.getAllowedOriginPatterns()).doesNotContain("*");
    }

    @Test
    void devMode_allowsRfc1918PrivateLanOn5173And4173_andRejectsOthers() {
        OriginValidator validator = new OriginValidator(
                "http://localhost:5173",
                true,
                true
        );

        assertThat(validator.isPrivateLanAllowed()).isTrue();
        assertThat(validator.isAllowedOrigin("http://192.168.1.84:5173")).isTrue();
        assertThat(validator.isAllowedOrigin("http://192.168.1.84:4173")).isTrue();
        assertThat(validator.isAllowedOrigin("http://10.0.0.42:5173")).isTrue();
        assertThat(validator.isAllowedOrigin("http://172.16.0.1:5173")).isTrue();
        assertThat(validator.isAllowedOrigin("http://172.31.255.254:4173")).isTrue();

        // Rejected: outside RFC1918, wrong port, wrong scheme, invalid octet, hostname, wildcard
        assertThat(validator.isAllowedOrigin("http://8.8.8.8:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("http://172.15.0.1:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("http://172.32.0.1:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("http://192.168.1.84:3000")).isFalse();
        assertThat(validator.isAllowedOrigin("http://192.168.1.84:8080")).isFalse();
        assertThat(validator.isAllowedOrigin("https://192.168.1.84:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("http://192.168.1.999:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("http://evil.example.com:5173")).isFalse();
        assertThat(validator.isAllowedOrigin("*")).isFalse();
        assertThat(validator.getAllowedOriginPatterns()).doesNotContain("*");
    }

    @WebMvcTest(AuthController.class)
    @Import({SecurityConfig.class, RateLimitFilter.class, JwtAuthenticationFilter.class})
    static class CorsAndCsrfErrorResponseTest {

        @Autowired
        private MockMvc mockMvc;

        @MockitoBean
        private AuthService authService;

        @MockitoBean
        private JwtService jwtService;

        @Test
        void disallowedOriginOnRegister_returns403JsonOriginNotAllowed() throws Exception {
            mockMvc.perform(post("/api/v1/auth/register")
                            .header("Origin", "http://192.168.1.84:5173")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"displayName\":\"User\",\"email\":\"u@example.com\",\"password\":\"Password123\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.status").value(403))
                    .andExpect(jsonPath("$.message").value("origin not allowed"));
        }

        @Test
        void missingCsrfHeaderOnRefresh_returns403JsonMissingHeader() throws Exception {
            mockMvc.perform(post("/api/v1/auth/refresh"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.status").value(403))
                    .andExpect(jsonPath("$.message").value("missing X-Requested-With header"));
        }
    }
}
