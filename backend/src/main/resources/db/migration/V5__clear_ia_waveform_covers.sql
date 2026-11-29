UPDATE albums
SET cover_url = NULL
WHERE source = 'INTERNET_ARCHIVE'
  AND cover_url LIKE '%archive.org/services/img/%';
