export interface BenchmarkItem {
  folder: string;
  ticker: string;
  label: string;
  category: string;
  macro_features: string[];
  last_close?: number | null;
  test_end_date?: string | null;
  live_change_pct?: number | null;
  live_date?: string;
  pred_t1?: number | null;
  ret_t1_pct?: number | null;
  pred_t7?: number | null;
  ret_t7_pct?: number | null;
  pred_t14?: number | null;
  forward_ret_pct?: number | null;
  signal_short?: string;
  signal_tone?: "bullish" | "bearish" | "neutral";
  confidence_pct?: number;
  spark?: number[];
  rmse: number | null;
  mae?: number | null;
  mape: number | null;
  da: number | null;
  prophet_rmse?: number | null;
  naive_rmse?: number | null;
  return_pct: number | null;
  sharpe?: number | null;
  max_dd?: number | null;
  bh_return_pct?: number | null;
  bh_sharpe?: number | null;
  bh_max_dd?: number | null;
  picp_95?: number | null;
  pinaw_95?: number | null;
  dm_stat_vs_prophet?: number | null;
  dm_pvalue_vs_prophet?: number | null;
}

export interface BenchmarksResponse {
  items: BenchmarkItem[];
  summary_xlsx?: string | null;
}

export interface LiveJobStatus {
  id: string;
  ticker: string;
  status: "running" | "done" | "error" | "cancelled";
  progress: number;
  stage: string;
  elapsed: number;
  error: string | null;
  result: LiveForecastResponse | null;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  source?: "local" | "gemini";
}

export interface ModelMetrics {
  RMSE: number;
  MAE: number;
  MAPE: number;
  DA: number | null;
}

export interface WalkForwardRow {
  "Mô hình": string;
  RMSE_Mean: number;
  RMSE_Std: number;
  MAE_Mean: number;
  MAPE_Mean: number;
  DA_Mean: number | null;
}

export interface DieboldMarianoComparison {
  baseline_model: string;
  baseline_col: string;
  n_obs: number;
  dm_stat: number;
  p_value: number;
  significant_95: boolean;
  significant_99: boolean;
  significance_code: string;
  candidate_better: boolean;
  loss_reduction_pct: number;
  conclusion: string;
}

export interface UncertaintyCalibrationReport {
  method?: string;
  conformal_q95?: number | null;
  effective_q95_mean?: number | null;
  nominal_pct: number;
  picp_pct: number;
  coverage_gap_pct: number;
  mpiw: number;
  pinaw_pct: number;
  relative_width_pct: number;
  covered_sessions: number;
  total_sessions: number;
  calibration_grade: string;
}

export interface StatisticalTestsReport {
  candidate_model: string;
  dm_comparisons: DieboldMarianoComparison[];
  uncertainty_calibration: UncertaintyCalibrationReport;
}

export interface BenchmarkSummary {
  ticker: string;
  best_params: {
    changepoint_prior_scale: number;
    units: number;
    dropout: number;
    lr: number;
    batch_size: number;
  };
  macro_features: string[];
  final_test_metrics: Record<string, ModelMetrics>;
  backtest: {
    hybrid: {
      "Total_Return_%": number;
      Sharpe_Ratio: number;
      "Max_Drawdown_%": number;
    };
    buy_and_hold: {
      "Total_Return_%": number;
      Sharpe_Ratio: number;
      "Max_Drawdown_%": number;
    };
  };
  walk_forward: WalkForwardRow[];
  statistical_tests?: StatisticalTestsReport;
}

export interface PredictionRow {
  date: string;
  actual: number | null;
  naive: number | null;
  prophet: number | null;
  lstm: number | null;
  hybrid_tech: number | null;
  hybrid_macro: number | null;
  ci_lower: number | null;
  ci_upper: number | null;
  cum_strat: number | null;
  cum_bh: number | null;
}

export interface OhlcvRow {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume?: number | null;
  sma20: number | null;
  ema50: number | null;
  bb_upper: number | null;
  bb_lower: number | null;
  rsi14: number | null;
  macd: number | null;
}

export interface LiveForwardPoint {
  step: string;
  date: string;
  display_date: string;
  mean: number;
  prophet: number;
  ci_lower: number;
  ci_upper: number;
  change_pct: number;
  paths: number[];
}

export interface LiveForwardHistoryRow extends OhlcvRow {
  display_date?: string;
}

export interface LiveForwardForecast {
  ticker: string;
  folder: string;
  live_price: number;
  prev_close: number;
  live_change_pct: number;
  live_date: string;
  updated_at: string;
  horizon: number;
  pred_t1: number;
  ret_t1_pct: number;
  pred_t7: number;
  ret_t7_pct: number;
  pred_t14: number;
  ret_t14_pct: number;
  ci_lower_t14: number;
  ci_upper_t14: number;
  signal_label: string;
  signal_short: string;
  signal_tone: "bullish" | "bearish" | "neutral";
  signal_reason: string;
  confidence_pct: number;
  buy_zone: [number, number];
  target_price: number;
  stop_loss: number;
  indicators: {
    rsi14: number;
    sma20: number;
    ema50: number;
    volatility_ann_pct: number;
  };
  recent_history: LiveForwardHistoryRow[];
  forecast: LiveForwardPoint[];
}

export interface BenchmarkDetailResponse {
  meta: {
    folder: string;
    ticker: string;
    label: string;
    category: string;
  };
  summary: BenchmarkSummary;
  predictions: PredictionRow[];
  ohlcv: OhlcvRow[];
  optuna_image: string | null;
  csv_url: string;
  live_forward?: LiveForwardForecast;
}

export interface LiveForecastPoint {
  date: string;
  display_date: string;
  mean: number;
  ci_lower: number;
  ci_upper: number;
}

export interface DerivativesAnalytics {
  contract_code: string;
  alias: string;
  underlying: string;
  futures_price: number;
  vn30_spot: number;
  basis_points: number;
  basis_pct: number;
  fair_value: number;
  mispricing_points: number;
  valuation_status: string;
  expiry_date: string;
  sessions_to_expiry: number;
  action: "LONG" | "SHORT" | "NEUTRAL" | string;
  action_label: string;
  delta_t1_points: number;
  delta_horizon_points: number;
  take_profit_price: number;
  stop_loss_price: number;
  multiplier_vnd: number;
  margin_ratio_pct: number;
  est_margin_per_contract_vnd: number;
  expected_pnl_per_contract_vnd: number;
  expected_margin_roi_pct: number;
}

export interface LiveForecastResponse {
  ticker: string;
  years: number;
  horizon: number;
  is_crypto: boolean;
  asset_class?: "derivatives" | "crypto" | "forex" | "commodity" | "equity";
  last_close: number;
  last_date: string;
  feature_cols?: string[];
  domain_features?: string[];
  macro_features?: string[];
  derivatives_analytics?: DerivativesAnalytics | null;
  fast_cache_hit?: boolean;
  inference_ms?: number;
  metrics: {
    RMSE: number;
    MAE: number;
    MAPE: number;
    DA: number;
  };
  statistical_tests?: StatisticalTestsReport;
  ohlcv: OhlcvRow[];
  forecast: LiveForecastPoint[];
  prophet_trend: { date: string; trend: number }[];
}


export interface MarketHistoryPoint {
  date: string;
  open?: number;
  high?: number;
  low?: number;
  close: number;
  volume: number;
}

export interface MarketIndexCard {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  change: number;
  change_pct: number;
  is_small: boolean;
  spark: number[];
  history: MarketHistoryPoint[];
  forecast_ticker: string;
}

export interface MarketStockItem {
  ticker: string;
  code: string;
  exchange?: "HOSE" | "HNX" | "UPCoM" | string;
  is_vn30?: boolean;
  name: string;
  sector: string;
  market_cap_bn?: number;
  weight: number;
  price: number;
  ref_price?: number;
  ceiling_price?: number | null;
  floor_price?: number | null;
  is_ceiling?: boolean;
  is_floor?: boolean;
  open?: number;
  high?: number;
  low?: number;
  high_52w?: number;
  low_52w?: number;
  ret_1w?: number;
  ret_1m?: number;
  sma20?: number;
  ema50?: number;
  rsi14?: number;
  change: number;
  change_pct: number;
  volume: number;
  vol_avg20: number;
  vol_ratio?: number;
  value_bn: number;
  foreign_net_bn: number;
  impact: number;
  spark?: number[];
  candles?: MarketHistoryPoint[];
  is_benchmark: boolean;
  benchmark_folder?: string | null;
}

export interface MarketSectorItem {
  name: string;
  change_pct: number;
  count: number;
  val_bn: number;
}

export interface MarketGlobalIndex {
  ticker: string;
  name: string;
  country: string;
  price: number;
  change_pct: number;
}

export interface MarketMacroCross {
  ticker: string;
  name: string;
  unit: string;
  price: number;
  change: number;
  change_pct: number;
  is_benchmark: boolean;
  benchmark_folder?: string | null;
}

export interface VnExchangeIndexInfo {
  code: string;
  date: string;
  price: number;
  change: number;
  change_pct: number;
  val_bn: number;
  avg20_val_bn?: number;
  adv: number;
  dec: number;
  unch: number;
}

export interface DerivativeContractItem {
  code: string;
  alias: string;
  underlying: "VN30" | "VN100" | string;
  expiry_date: string;
  sessions_left: number;
  price: number | null;
  change: number | null;
  change_pct: number | null;
  basis: number | null;
  volume: number;
  vol_avg20: number;
  vol_ratio_pct: number;
  value_bn: number;
  foreign_net_bn: number;
}

export interface DerivativesOverview {
  live_feed: boolean;
  vn30_spot: number;
  vn30_change_pct: number;
  vn30_history: MarketHistoryPoint[];
  f1m_history: MarketHistoryPoint[];
  contracts: DerivativeContractItem[];
}

export interface CommodityMarketItem {
  ticker: string;
  name: string;
  category: "Năng lượng" | "Kim loại" | "Nông sản" | "Nguyên liệu công nghiệp" | string;
  contract: string;
  unit: string;
  price: number;
  change: number;
  change_pct: number;
  ret_1m: number;
  volume: number;
  spark: number[];
  related_vn_codes: string[];
  is_benchmark: boolean;
  benchmark_folder?: string | null;
}

export interface CryptoAssetItem {
  rank: number;
  symbol: string;
  name: string;
  forecast_ticker: string;
  is_stable: boolean;
  price: number;
  change_24h_pct: number;
  change_7d_pct: number;
  high_24h: number;
  low_24h: number;
  market_cap_bn_usd: number;
  dominance_pct: number;
  volume_24h_bn_usd: number;
  spark: number[];
}

export interface MarketEventItem {
  id: string;
  code: string;
  company_name: string;
  exchange: string;
  category: "cash_dividend" | "stock_dividend" | "rights_issue" | "market";
  category_label: string;
  title: string;
  ex_date: string;
  record_date: string;
  pay_date: string;
  cash_vnd?: number | null;
  yield_pct?: number | null;
  ratio_text?: string | null;
  stock_price?: number | null;
  value_bn?: number | null;
  ticker?: string | null;
}

export interface MarketOverviewResponse {
  updated_at: string;
  live_source: boolean;
  foreign_real?: boolean;
  vn_indices?: Record<string, VnExchangeIndexInfo>;
  index_cards: MarketIndexCard[];
  breadth: {
    adv: number;
    unch: number;
    dec: number;
    total: number;
    hose_adv?: number;
    hose_dec?: number;
    hose_val_bn?: number;
    hose_avg20_val_bn?: number;
    is_full_3_exchanges?: boolean;
    total_val_bn: number;
    avg20_val_bn: number;
    liq_ratio_pct: number;
    foreign_buy_bn: number;
    foreign_sell_bn: number;
    foreign_net_bn: number;
  };
  stocks: MarketStockItem[];
  sectors: MarketSectorItem[];
  global_indices: MarketGlobalIndex[];
  macro_cross: MarketMacroCross[];
  derivatives?: DerivativesOverview;
  commodities?: CommodityMarketItem[];
  crypto_assets?: CryptoAssetItem[];
  events_feed?: MarketEventItem[];
}


export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
  email: string;
  role_title: string;
  avatar_bg: string;
  initials: string;
  verified: boolean;
  user_role?: "admin" | "user" | string;
  is_admin?: boolean;
  is_locked?: boolean;
  avatar_url?: string;
  phone?: string;
  bio?: string;
}

export interface AdminUserRow extends AuthUser {
  created_at: string;
  post_count: number;
  session_count: number;
}

export interface AuditLogItem {
  id: number;
  actor: string;
  action: string;
  target: string;
  time: string;
  exact_time?: string;
}

export interface AdminOverviewResponse {
  stats: {
    total_users: number;
    admin_count: number;
    locked_count: number;
    active_sessions: number;
    total_posts: number;
    total_comments: number;
    total_forecasts: number;
    total_alerts: number;
    total_resets: number;
    total_watchlists?: number;
    total_audits?: number;
  };
  sentiment_breakdown?: {
    bullish: number;
    neutral: number;
    bearish: number;
  };
  table_distribution?: {
    group: string;
    count: number;
    color: string;
  }[];
  telemetry?: {
    uptime_sec: number;
    memory_mb: number;
    total_requests: number;
    error_rate_pct: number;
    avg_latency_ms: number;
    p95_latency_ms: number;
    health_score: number;
    latency_bars: { ts: string; path: string; ms: number; status: number }[];
    traffic_14d: { date: string; api_requests: number; sql_queries: number; ai_jobs: number }[];
    endpoints: { route: string; hits: number; avg_ms: number }[];
  };
  db: DbStatus;
  smtp: {
    configured: boolean;
    smtp_email: string | null;
    host: string;
    port: number;
  };
  gemini_configured: boolean;
  cloud_storage?: {
    provider: string;
    label: string;
    cloud_ready: boolean;
  };
  cache_info?: {
    live_cache_items: number;
    bench_cache_items: number;
    market_cached: boolean;
  };
}

export interface DbStatus {
  engine: string;
  is_sqlserver: boolean;
  server: string | null;
  database: string;
  driver: string | null;
  label: string;
}

export interface CommunityChartSnapshot {
  ticker: string;
  subtitle: string;
  last_price: number;
  target_price: number;
  expected_pct: number;
  points: number[];
  is_forecast?: boolean;
}

export interface ForecastHistoryOverlayPoint {
  date: string;
  display_date: string;
  mean: number;
  ci_lower: number;
  ci_upper: number;
  actual: number | null;
}

export interface ForecastHistoryItem {
  id: number;
  ticker: string;
  horizon: number;
  years: number;
  base_date: string;
  last_close: number;
  pred_final: number;
  expected_ret_pct: number;
  rmse: number;
  mape: number;
  da: number;
  forecast: ForecastHistoryOverlayPoint[];
  matched_days: number;
  realized_mape: number | null;
  current_market_price?: number | null;
  created_at: string;
}

export interface PriceAlertItem {
  id: number;
  user_id: number | null;
  ticker: string;
  asset_name?: string;
  condition_type: "price_above" | "price_below" | "rsi_below" | "rsi_above" | "change_pct_above";
  threshold: number;
  current_value: number;
  triggered: boolean;
  note: string;
  is_active: boolean;
  created_at: string;
  last_triggered_at?: string | null;
  email_notified?: boolean;
}

export interface PortfolioWeightItem {
  ticker: string;
  name: string;
  weight_pct: number;
  amount_vnd: number;
}

export interface PortfolioAllocation {
  name: string;
  expected_return_pct: number;
  volatility_pct: number;
  sharpe: number;
  sortino?: number;
  var_95_daily_pct?: number;
  cvar_95_daily_pct?: number;
  cvar_95_vnd?: number;
  max_drawdown_pct?: number;
  weights: PortfolioWeightItem[];
}

export interface PortfolioOptimizationResponse {
  tickers: string[];
  skipped_tickers?: string[];
  capital: number;
  rf_rate_pct: number;
  sessions_used: number;
  covariance_method?: string;
  shrinkage_delta?: number;
  optimizer?: string;
  max_weight_pct?: number;
  min_weight_pct?: number;
  use_ai_views?: boolean;
  usdvnd_rate?: number;
  assets: {
    ticker: string;
    name: string;
    last_price: number;
    ann_return_pct: number;
    hist_return_pct?: number;
    ai_view_pct?: number;
    ann_vol_pct: number;
  }[];
  correlation: number[][];
  max_sharpe: PortfolioAllocation;
  min_volatility: PortfolioAllocation;
  equal_weight: PortfolioAllocation;
  frontier: { vol: number; ret: number; sharpe: number }[];
}
