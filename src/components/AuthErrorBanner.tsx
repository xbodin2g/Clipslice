import React from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

interface AuthErrorBannerProps {
  error: string | null;
  onRetry?: () => void;
}

export const AuthErrorBanner: React.FC<AuthErrorBannerProps> = ({
  error,
  onRetry,
}) => {
  if (!error) return null;

  const lower = error.toLowerCase();
  const isUnauthorizedDomain =
    lower.includes('auth/unauthorized-domain') ||
    lower.includes('unauthorized-domain');

  const isApiDisabled =
    error.includes('youtube.googleapis.com') ||
    lower.includes('has not been used in project') ||
    lower.includes('is disabled');

  const apiDisabledMatch = error.match(
    /https:\/\/console\.developers\.google\.com\/apis\/api\/youtube\.googleapis\.com[^\s]*/
  );
  const activationUrl =
    apiDisabledMatch?.[0] ||
    'https://console.developers.google.com/apis/api/youtube.googleapis.com/overview?project=928801217419';

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
  const gcpCredentialsUrl = `https://console.cloud.google.com/apis/credentials?project=${firebaseConfig.projectId}`;

  if (isUnauthorizedDomain) {
    return (
      <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800 space-y-2.5">
        <p className="font-semibold">
          Domaine non autorisé pour la connexion Google ({currentHost || 'ce domaine'})
        </p>
        <p className="text-red-700 leading-relaxed">
          Ajoutez <strong className="font-mono">{currentHost}</strong> dans{' '}
          <strong>Firebase Authentication &gt; Settings &gt; Domaines autorisés</strong>, puis vérifiez que{' '}
          <strong className="font-mono">https://{currentHost}</strong> est dans les origines JavaScript autorisées du client OAuth Google Cloud.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href={firebaseAuthSettingsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <span>Firebase Domaines autorisés</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href={gcpCredentialsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100/50"
          >
            <span>Google Cloud OAuth</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100/50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Réessayer</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isApiDisabled) {
    return (
      <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800 space-y-2.5">
        <p className="font-semibold">
          YouTube Data API v3 n'est pas encore activée sur ce projet Google Cloud.
        </p>
        <p className="text-red-700 leading-relaxed">
          Ouvrez le lien ci-dessous, cliquez sur <strong>Activer</strong>, attendez 1 à 2 minutes puis réessayez.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href={activationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <span>Activer YouTube Data API v3</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100/50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Réessayer</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
      {error}
    </div>
  );
};
