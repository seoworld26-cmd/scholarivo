import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import { App } from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { ScholarDataProvider } from "@/context/ScholarDataContext.tsx"
import { CurrentUserProvider } from "@/context/CurrentUserContext.tsx"
import { PlatformDesignProvider } from "@/context/PlatformDesignContext.tsx"
import { PublicScholarPersistenceBridge } from "@/context/PublicScholarContext.tsx"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <CurrentUserProvider>
        <ScholarDataProvider>
          <PlatformDesignProvider>
            <PublicScholarPersistenceBridge />
            <App />
          </PlatformDesignProvider>
        </ScholarDataProvider>
      </CurrentUserProvider>
    </ThemeProvider>
  </StrictMode>
)
