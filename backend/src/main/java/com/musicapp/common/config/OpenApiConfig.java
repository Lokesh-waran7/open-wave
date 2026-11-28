package com.musicapp.common.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI musicAppOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Ad-Free Music App API")
                        .version("v1")
                        .description("Cross-platform, legally licensed music streaming API (with Jam)")
                        .license(new License().name("Open Source / Creative Commons Catalog")));
    }
}
