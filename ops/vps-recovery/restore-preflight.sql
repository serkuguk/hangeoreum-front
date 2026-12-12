BEGIN READ ONLY;

DO $$
BEGIN
    IF EXISTS (
        SELECT FROM unnest(ARRAY['users', 'refresh_tokens', 'password_reset_tokens', 'courses', 'lessons',
                                'media_clips', 'flyway_schema_history']) AS required(name)
        WHERE to_regclass('public.' || required.name) IS NULL
    ) THEN
        RAISE EXCEPTION 'Expected Hangeoreum tables are missing';
    END IF;

    IF EXISTS (
        SELECT FROM pg_tables WHERE schemaname = 'public' AND tableowner <> current_user
    ) THEN
        RAISE EXCEPTION 'Unexpected owner of a restored table';
    END IF;
END $$;

COMMIT;
