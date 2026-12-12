# Boom MaiChin

Game đặt bom trên lưới, nhiều người chơi, chạy trên trình duyệt. Toàn bộ hình ảnh, âm thanh, nhân vật và bản đồ là bản gốc, vẽ và tổng hợp bằng code.

- Client: Vite + TypeScript + Canvas 2D (`client/`)
- Server: Cloudflare Worker + Durable Objects dùng SQLite (`server/`), gói miễn phí
- Logic trận đấu dùng chung client/server: `shared/`

## Chạy thử trên máy
```
npm install
npm run local        # build rồi chạy wrangler dev ở http://localhost:8787
```

## Deploy lên Cloudflare Workers (miễn phí)
Cách 1, tự động khi push GitHub: Cloudflare dashboard → Workers & Pages → Create → Import a repository → chọn repo này.
Tên Worker: `boomformywife`. Build command: để trống. Deploy command: `npx wrangler deploy` (wrangler tự chạy `npm run build`).

Cách 2, từ máy: `npx wrangler login` rồi `npm run deploy`.

Địa chỉ sau khi deploy: `https://boomformywife.<subdomain-workers-dev-của-bạn>.workers.dev`

## Kiểm thử
- `npm run test:sim` kiểm tra luật chơi và 200 trận bot
- `node tools/api-test.mjs` kiểm tra API và phòng chơi (cần server local đang chạy)
