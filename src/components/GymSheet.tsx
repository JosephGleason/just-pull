import React from "react";
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "../theme";
import { useGym } from "../hooks/useGym";

interface SheetProps {
  label: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  busy?: boolean;
  onShow?: () => void;
  onBack?: () => void;
  scrollPosition?: React.RefObject<number>;
  footer?: React.ReactNode;
}

export function GymSheet({ label, title, onClose, children, busy, footer, onShow, onBack, scrollPosition }: SheetProps) {
  const insets = useSafeAreaInsets();
  // In an Android dialog, the keyboard-hide event can still report part
  // of the system bars as keyboard space. Drop that padding on dismissal.
  const [keyboardOpen, setKeyboardOpen] = React.useState(() => Platform.OS === "android" && Keyboard.isVisible());
  React.useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const scroll = React.useRef<ScrollView>(null);
  const restore = React.useRef(scrollPosition?.current);
  return (
    <Modal transparent animationType="fade" onShow={onShow} onRequestClose={busy ? () => {} : onBack ?? onClose}>
      <KeyboardAvoidingView
        style={[ui.scrim, { paddingTop: insets.top + 12 }]}
        behavior={Platform.OS === "ios" || keyboardOpen ? "padding" : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} disabled={busy} accessible={false} onPress={onClose} />
        <View style={[ui.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <View style={ui.header}>
            <View style={{ flex: 1 }}>
              <Text style={ui.caption}>{label.toUpperCase()}</Text>
              <Text style={ui.title} numberOfLines={2} adjustsFontSizeToFit>{title.toUpperCase()}</Text>
            </View>
            <Pressable style={ui.close} disabled={busy} onPress={onClose}
              accessibilityRole="button" accessibilityLabel={`Close ${label.toLowerCase()}`}>
              <Text style={ui.link}>CLOSE</Text>
            </Pressable>
          </View>
          <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={ui.content}
            onScroll={scrollPosition && (event => { scrollPosition.current = event.nativeEvent.contentOffset.y; })}
            scrollEventThrottle={32}
            onContentSizeChange={scrollPosition && (() => {
              if (restore.current) scroll.current?.scrollTo({ y: restore.current, animated: false });
              restore.current = undefined;
            })}
            bounces={false} automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}>
            {children}
          </ScrollView>
          {!!footer && <View style={ui.footer}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Never silently use a default rack or a blank note after a failed read.
export function GymReady({ children }: React.PropsWithChildren) {
  const { status, store } = useGym();
  if (status === "loading") return <Text style={ui.body}>Opening your gym settings…</Text>;
  if (status === "error") return (
    <Pressable style={ui.secondary} accessibilityRole="button" onPress={store.load}>
      <Text style={ui.error}>Couldn’t read your gym settings. Tap to retry.</Text>
    </Pressable>
  );
  return <>{children}</>;
}

export const ui = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: colors.overlay },
  sheet: { width: "100%", maxWidth: 540, maxHeight: "100%", backgroundColor: colors.surface,
    borderTopColor: colors.hairlineStrong, borderTopWidth: 1 },
  footer: { paddingHorizontal: 18, paddingVertical: 8, gap: 6, borderTopWidth: 1, borderTopColor: colors.hairline },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18,
    paddingTop: 14, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.hairline },
  close: { minWidth: 50, minHeight: 44, justifyContent: "center", alignItems: "flex-end" },
  content: { gap: 14, paddingHorizontal: 18, paddingVertical: 14 },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 30, lineHeight: 39 },
  caption: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 1, color: "#B9B4AA" },
  link: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.5 },
  body: { color: colors.text, fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  detail: { color: "#B9B4AA", fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  error: { color: colors.pr, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
  input: { backgroundColor: colors.surfaceElevated, color: colors.text, fontFamily: fonts.medium,
    fontSize: 18, minHeight: 50, paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1, borderColor: colors.hairlineStrong },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  primary: { minHeight: 54, alignItems: "center", justifyContent: "center", paddingHorizontal: 12,
    backgroundColor: colors.accent },
  action: { textAlign: "center", color: colors.textInverse, fontFamily: fonts.monoBold, fontSize: 14, letterSpacing: 0.5 },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 10,
    borderWidth: 1, borderColor: colors.hairlineStrong },
  disabled: { opacity: 0.4 },
});
