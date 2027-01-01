package access

import "context"

func (s *Service) readPalette(ctx context.Context, key string) (string, error) {
	return New(s.db).GetAccountPalette(ctx, GetAccountPaletteParams{
		SessionHash: digest(key), ExpiresAt: s.now(),
	})
}

func (s *Service) updatePalette(ctx context.Context, key string, value AccountPalettePalette) (string, error) {
	return New(s.db).SetAccountPalette(ctx, SetAccountPaletteParams{
		SessionHash: digest(key), NowAt: s.now(), Palette: string(value),
	})
}
