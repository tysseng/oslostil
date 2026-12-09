/// <reference types="vite/client" />
/** Enables the dev panel and its shortcuts only on the dev server and in the dev build. */
declare const __DEV_MODE_DEFAULT__: boolean;

interface ImportMetaEnv {
  /** Base URL of the score server (server/). Without it only the local highscore table exists. */
  readonly VITE_SCORE_API_URL?: string;
  /** 'true' lets dev builds post to the global table (e.g. against a local score server). */
  readonly VITE_SCORE_API_ALLOW_DEV?: string;
  /** PostHog project key (phc_…). Without it no analytics are sent. */
  readonly VITE_POSTHOG_KEY?: string;
  /** PostHog ingestion host; defaults to EU Cloud (https://eu.i.posthog.com). */
  readonly VITE_POSTHOG_HOST?: string;
  /** 'true' lets dev builds send analytics. */
  readonly VITE_POSTHOG_ALLOW_DEV?: string;
}
