import React from "react";

interface Props { children: React.ReactNode; routeName?: string; fallback?: React.ReactNode; }
interface State { error?: Error; }

export class PublicRouteErrorBoundary extends React.Component<Props, State> {
  state: State = {};

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (import.meta.env.DEV) console.error(`[Public route] ${this.props.routeName || "Public content"} failed to render.`, error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback;
    return <div className="mx-auto w-full max-w-3xl px-4 py-16"><div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-950"><h1 className="text-xl font-semibold">This profile section could not be displayed.</h1><p className="mt-2 text-sm">The navigation remains available; please try another section or refresh this page.</p>{import.meta.env.DEV && <p className="mt-3 text-xs text-amber-800">See the browser console for the {this.props.routeName || "public content"} error.</p>}</div></div>;
  }
}
