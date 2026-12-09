# TradeWise – paper trading platform (simulated, no real money)

React + Vite · Express · SQLite (better-sqlite3) · JWT · bcryptjs · Recharts

## Run (Node 18+)
```
cp .env.example server/.env      # set JWT_SECRET
npm run install:all
npm run server                    # terminal 1 → http://localhost:4000
npm run client                    # terminal 2 → http://localhost:5173
```
Register an account: it starts with ₹10,00,000 virtual cash. No demo data is seeded.

## What is built
Auth (register/login/me, protected routes), dashboard (1W–ALL performance, allocation, recent trades, watchlist), market explorer (15 stocks, search/sort/sector filter),
stock detail with buy/sell, watchlist, portfolio, transaction history, trading journal (create/edit/delete), analytics (win rate, realized P&L, best/worst, monthly chart, allocation),
settings (profile, display currency INR/USD/EUR at fixed approximate rates, change password, reset portfolio with confirmation, logout).
Money is integer paise; trades run in a SQLite transaction on the server with average-cost accounting; prices are deterministic and labelled simulated.

## Test status
Verified by running: server starts; register/login; buy; insufficient-balance and oversell rejection; holdings/cash maths; user data isolation (other user sees 0 trades, cannot edit another's journal);
journal CRUD; analytics; password change + re-login; performance endpoint; reset; client `vite build` succeeds.
Not verified: UI in a browser, responsive layouts at 1440/1024/768/375, concurrent-order behaviour.
