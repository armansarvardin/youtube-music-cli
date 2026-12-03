// YouTube Music account screen: who is signed in, or the sign-in steps.
import { Box, Text } from "ink";
import { useCallback, useEffect, useRef, useState } from "react";

import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import {
  COOKIE_LOGIN_HINT,
  getAuthService,
  OAUTH_UNSUPPORTED_MESSAGE,
} from "../../services/auth/auth.service.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";

type LoginState = "idle" | "pending" | "authenticating" | "success" | "error";

const RETRY_HINTS = [["r", "Retry"]] as const;
const NO_HINTS = [] as const;

/**
 * A message that may be longer than the line: it wraps instead of being cut
 * off, and lines the message itself indents (commands) keep their indent.
 */
function Paragraph({ text, color }: { text: string; color?: string }) {
  return (
    <Box
      flexDirection="column"
      flexShrink={0}
      paddingLeft={2}
    >
      {text.split("\n").map((line, index) => (
        <Text
          key={index}
          color={color}
          wrap="wrap"
        >
          {line}
        </Text>
      ))}
    </Box>
  );
}

export default function LoginView() {
  const { theme } = useTheme();
  const { dispatch } = useNavigation();
  const authService = getAuthService();
  const status = authService.getStatus();

  const [loginState, setLoginState] = useState<LoginState>("idle");
  const [progress, setProgress] = useState("Starting login...");
  const [deviceCode, setDeviceCode] = useState<{
    verificationUrl: string;
    userCode: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCookieFallback, setShowCookieFallback] = useState(false);
  const loginInitiated = useRef(false);

  useKeyBinding(resolveKeybinding("BACK"), () => {
    dispatch({ category: "GO_BACK" });
  });

  const handleLogin = useCallback(async () => {
    if (status.loggedIn) {
      return;
    }

    setLoginState("pending");
    setProgress("Starting login...");
    setError(null);
    setShowCookieFallback(false);
    setDeviceCode(null);

    const result = await getAuthService().signIn({
      onProgress: message => {
        setProgress(message);
      },
      onDeviceCode: info => {
        setDeviceCode(info);
        setLoginState("authenticating");
      },
    });

    if (result.success) {
      setLoginState("success");
      return;
    }

    setLoginState("error");
    setError(result.error ?? "Login failed");
    setShowCookieFallback(true);
  }, [status.loggedIn]);

  useKeyBinding(["r"], () => {
    if (loginState === "error" || showCookieFallback) {
      setLoginState("idle");
      setError(null);
      setShowCookieFallback(false);
      loginInitiated.current = true;
      void handleLogin();
    }
  });

  useEffect(() => {
    if (status.loggedIn || loginInitiated.current) {
      return;
    }

    loginInitiated.current = true;
    queueMicrotask(() => {
      void handleLogin();
    });
  }, [handleLogin, status.loggedIn]);

  if (status.loggedIn) {
    return (
      <Screen
        title="Account"
        meta="signed in"
        hints={NO_HINTS}
      >
        <Notice>
          Signed in as{" "}
          <Text
            bold
            color={theme.colors.primary}
          >
            {status.accountName ?? "YouTube account"}
          </Text>
        </Notice>
        {status.method === "cookie" ? (
          <Notice>Using cookie-based authentication</Notice>
        ) : (
          <>
            <Paragraph
              text={OAUTH_UNSUPPORTED_MESSAGE}
              color={theme.colors.warning}
            />
            {!status.tokenValid ? (
              <Notice kind="warning">
                Token expired (will refresh automatically)
              </Notice>
            ) : null}
          </>
        )}
      </Screen>
    );
  }

  if (loginState === "authenticating" && deviceCode) {
    return (
      <Screen
        title="Account"
        meta="waiting for you"
        hints={NO_HINTS}
      >
        <Notice>
          Open{" "}
          <Text
            bold
            color={theme.colors.primary}
          >
            {deviceCode.verificationUrl}
          </Text>{" "}
          in your browser and enter this code:
        </Notice>
        <Box
          flexShrink={0}
          height={3}
          alignItems="center"
          paddingLeft={4}
        >
          <Text
            bold
            color={theme.colors.accent}
          >
            {deviceCode.userCode.split("").join(" ")}
          </Text>
        </Box>
        <Notice>Waiting for authorization…</Notice>
      </Screen>
    );
  }

  if (loginState === "success") {
    return (
      <Screen
        title="Account"
        meta="signed in"
        hints={NO_HINTS}
      >
        <Notice kind="success">✓ Successfully signed in</Notice>
      </Screen>
    );
  }

  if (loginState === "error") {
    return (
      <Screen
        title="Account"
        meta="sign-in failed"
        hints={RETRY_HINTS}
      >
        <Notice kind="error">✗ Login failed</Notice>
        {error ? (
          <Paragraph
            text={error}
            color={theme.colors.dim}
          />
        ) : null}
        {showCookieFallback ? <Paragraph text={COOKIE_LOGIN_HINT} /> : null}
      </Screen>
    );
  }

  return (
    <Screen
      title="Account"
      meta="signing in"
      hints={NO_HINTS}
    >
      <Notice>{progress}</Notice>
    </Screen>
  );
}
