package com.musicapp.catalog.controller;

import com.musicapp.auth.security.JwtAuthenticationFilter;
import com.musicapp.auth.service.JwtService;
import com.musicapp.catalog.dto.HomeResponse;
import com.musicapp.catalog.dto.TrackDto;
import com.musicapp.catalog.model.CatalogSource;
import com.musicapp.catalog.service.CatalogService;
import com.musicapp.common.config.RateLimitFilter;
import com.musicapp.common.config.SecurityConfig;
import com.musicapp.common.dto.PagedResponse;
import com.musicapp.common.exception.ResourceNotFoundException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(CatalogController.class)
@Import({SecurityConfig.class, RateLimitFilter.class, JwtAuthenticationFilter.class})
class CatalogControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CatalogService catalogService;

    @MockitoBean
    private JwtService jwtService;

    @Test
    void homeEndpoint_isPublicAndReturnsPagedData() throws Exception {
        TrackDto track = new TrackDto(
                UUID.randomUUID(),
                "Creative Track",
                UUID.randomUUID(),
                "CC Artist",
                null,
                null,
                null,
                210,
                "electronic",
                "https://cdn.example.com/audio.mp3",
                192,
                "CC BY",
                "https://creativecommons.org/licenses/by/4.0/",
                CatalogSource.JAMENDO,
                "jam-123",
                true
        );
        HomeResponse home = new HomeResponse(
                new PagedResponse<>(List.of(track), 0, 20, 1, 1, false),
                new PagedResponse<>(List.of(), 0, 20, 0, 0, false),
                List.of("electronic")
        );
        when(catalogService.getHome(0, 20)).thenReturn(home);

        mockMvc.perform(get("/api/v1/home"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.featuredTracks.items[0].title").value("Creative Track"))
                .andExpect(jsonPath("$.featuredTracks.items[0].licenseType").value("CC BY"))
                .andExpect(jsonPath("$.genres[0]").value("electronic"));
    }

    @Test
    void getTrack_returnsConsistentApiErrorOn404() throws Exception {
        UUID missingId = UUID.randomUUID();
        when(catalogService.getTrack(missingId)).thenThrow(new ResourceNotFoundException("Track not found: " + missingId));

        mockMvc.perform(get("/api/v1/tracks/{id}", missingId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.error").value("Not Found"))
                .andExpect(jsonPath("$.path").value("/api/v1/tracks/" + missingId));
    }
}
