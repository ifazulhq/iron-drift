interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityApi {
  accounts: {
    id: {
      initialize(opts: {
        client_id: string;
        callback: (res: GoogleCredentialResponse) => void;
        ux_mode?: "popup";
      }): void;
      renderButton(
        parent: HTMLElement,
        options: {
          theme?: "outline" | "filled_blue" | "filled_black";
          size?: "large" | "medium" | "small";
          text?: "signin_with" | "signup_with" | "continue_with";
          shape?: "rectangular" | "pill";
          width?: number;
        }
      ): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityApi;
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadGoogleGsiScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.google?.accounts?.id) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.id));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export async function renderGoogleSignInButton(
  container: HTMLElement,
  clientId: string,
  onCredential: (credential: string) => void
): Promise<boolean> {
  const ready = await loadGoogleGsiScript();
  if (!ready || !window.google?.accounts?.id) return false;
  container.innerHTML = "";
  window.google.accounts.id.initialize({
    client_id: clientId,
    ux_mode: "popup",
    callback: (res) => {
      if (res.credential) onCredential(res.credential);
    }
  });
  window.google.accounts.id.renderButton(container, {
    theme: "filled_black",
    size: "medium",
    text: "continue_with",
    shape: "rectangular",
    width: 240
  });
  return true;
}
