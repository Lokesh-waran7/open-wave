package com.musicapp.ingestion;

import com.musicapp.catalog.model.CatalogSource;

import java.util.List;

public interface CatalogSourceImporter {
    CatalogSource getSource();
    boolean isEnabled();
    List<IngestedTrackData> fetchTracks(int limit);
}
