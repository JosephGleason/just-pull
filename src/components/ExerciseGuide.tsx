import React, { memo, useMemo, useState } from "react";
import { Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { guides, guideKey, guideKeys, type GuideKey } from "../guides/catalog";
import { guidePanels } from "../guides/guideImages";
import { GymSheet, ui } from "./GymSheet";
import { formVideos } from "../guides/formVideos";
import { FormVideo } from "./FormVideo";
import { colors, fonts } from "../theme";

const Artwork = memo(function Artwork({ id }: { id: GuideKey }) {
  const [imageError, setImageError] = useState(false);
  // Keep one style across the pair, including when a picture fails while enlarged.
  const { pictures, drawings } = useMemo(() => guidePanels(id, imageError), [id, imageError]);
  const { from, to } = guides[id];
  const [zoom, setZoom] = useState<number | null>(null);
  const labels = [from, to];
  return (
    <View style={styles.pictures}>
      <View style={styles.pair}>
        {labels.map((label, i) => {
          if (zoom !== null && i !== zoom) return null;
          return (
            <Pressable key={i} style={styles.frame} onPress={() => setZoom(zoom === null ? i : null)}
              accessibilityRole="button" accessibilityLabel={zoom === null ? `Enlarge ${label} position` : "Show both positions"}>
              <View style={styles.frameTitle}>
                <Text style={styles.position} numberOfLines={1} adjustsFontSizeToFit>{i + 1} · {label.toUpperCase()}</Text>
                <Text style={styles.icon}>{zoom === null ? "↗" : "−"}</Text>
              </View>
              <View style={[styles.figure, zoom !== null && styles.large]} pointerEvents="none">
                {pictures ? (
                  <Image source={pictures[i]} style={styles.photo} resizeMode="contain"
                    accessible={false} fadeDuration={0} onError={() => setImageError(true)} />
                ) : (
                  <SvgXml width="100%" height="100%" xml={drawings[i]} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      {zoom !== null &&
        <View style={styles.pair}>
          <Pressable style={[ui.secondary, styles.frame]} accessibilityRole="button" onPress={() => setZoom(null)}>
            <Text style={ui.link}>BOTH</Text>
          </Pressable>
          <Pressable style={[ui.secondary, styles.frame]} accessibilityRole="button" onPress={() => setZoom(1 - zoom)}>
            <Text style={ui.link}>{zoom === 0 ? "NEXT ›" : "‹ START"}</Text>
          </Pressable>
        </View>}
    </View>
  );
});

export function GuideSheet({ id, onClose, onBack }: {
  id: GuideKey; onClose: () => void; onBack?: () => void;
}) {
  const item = guides[id];
  const [error, setError] = useState(false);
  function openReference() {
    Linking.openURL(item.reference).catch(() => setError(true));
  }
  return (
    <GymSheet label="Exercise guide" title={item.name} onClose={onClose} onBack={onBack}
      footer={onBack && (
        <Pressable style={ui.secondary} onPress={onBack} accessibilityRole="button">
          <Text style={ui.link}>‹ ALL EXERCISES</Text>
        </Pressable>
      )}>
      <View style={styles.intro}>
        <Text style={ui.caption}>{item.equipment.toUpperCase()}</Text>
        <Text style={ui.body}><Text style={styles.accent}>Works </Text>{item.muscles}</Text>
      </View>
      <Artwork id={id} key={id} />
      <FormVideo id={id} key={`video-${id}`} />
      <View style={styles.textGroup}>
        <Text style={styles.section}>SETUP</Text>
        <Text style={ui.body}>{item.setup}</Text>
      </View>
      <View style={styles.textGroup}>
        <Text style={styles.section}>MOVEMENT</Text>
        <Text style={ui.body}>{item.motion}</Text>
      </View>
      <View style={styles.warning}>
        <Text style={[styles.section, { color: colors.pr }]}>WATCH FOR</Text>
        <Text style={ui.body}>{item.mistake}</Text>
      </View>
      <Text style={ui.detail}>Use a load you can control. Stop if you feel pain. Ask a qualified coach to check unfamiliar movements.</Text>
      <Pressable onPress={openReference} accessibilityRole="link" style={styles.reference}
        accessibilityLabel={`Open ${item.name} reference in the browser`}>
        <Text style={ui.link}>EXERCISE REFERENCE ↗</Text>
      </Pressable>
      {error && <Text style={ui.detail}>Couldn’t open the browser. This guide still works offline.</Text>}
    </GymSheet>
  );
}

export function GuideButton({ liftKey, name, inline = false, context }: {
  liftKey: string; name: string; inline?: boolean; context?: "warm-up" | "rest" | "preparation";
}) {
  const [open, setOpen] = useState(false);
  const id = guideKey(liftKey);
  if (!id) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Exercise guide for ${name}${context ? " during " + context : ""}`}
        style={inline ? styles.inline : styles.trigger} onPress={() => setOpen(true)}>
        <Text style={styles.link}>{inline ? "EXERCISE GUIDE ›" : "GUIDE"}</Text>
      </Pressable>
      {open && <GuideSheet id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

const aliases: Partial<Record<GuideKey, string>> = {
  ohp: "ohp", bb_rows: "bb rows", lat_raise: "lat raise", chinups: "chinups chin ups",
  tricep_ext: "tricep ext", swap_machine_ohp: "ohp", swap_db_ohp: "ohp",
};

export function GuideLibrary({ onClose }: { onClose: () => void }) {
  const scrollPosition = React.useRef(0);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GuideKey>();
  if (selected) return <GuideSheet id={selected} onClose={onClose} onBack={() => setSelected(undefined)} />;
  const parts = query.trim().toLowerCase().split(/\s+/);
  const matches = guideKeys.filter(key => {
    const item = guides[key];
    const clip = formVideos[key];
    const words = [item.name, item.equipment, item.muscles, aliases[key],
      clip && "video youtube", clip?.variation, clip?.creator].join(" ").toLowerCase();
    return parts.every(word => words.includes(word));
  });
  return (
    <GymSheet title="Exercise guides" label={`${guideKeys.length} lifts · illustrations offline`} onClose={onClose} scrollPosition={scrollPosition}>
      <TextInput style={[ui.input, styles.search]} placeholder="Lift, muscle or equipment" numberOfLines={1} value={query}
        accessibilityLabel="Search exercise guides" accessibilityHint="Search by name, muscle or equipment" autoCapitalize="none" autoCorrect={false}
        placeholderTextColor="#A9A398" returnKeyType="search" onChangeText={setQuery} />
      {matches.length === 0 &&
        <Text style={ui.detail}>No matching lifts. Try a movement such as “row” or equipment such as “cable”.</Text>}
      {[false, true].map(swap => {
        const group = matches.filter(k => k.startsWith("swap_") === swap);
        return group.length > 0 && (
          <View key={String(swap)}>
            <Text style={styles.section}>{swap ? "ALTERNATIVES" : "YOUR PROGRAM"} · {group.length}</Text>
            {group.map(key => (
              <Pressable key={key} onPress={() => setSelected(key)} accessibilityRole="button"
                accessibilityLabel={`Read ${guides[key].name} guide`}
                accessibilityHint={formVideos[key] ? "Includes a YouTube form video" : undefined} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={ui.body}>{guides[key].name}</Text>
                  <Text style={ui.detail}>{guides[key].equipment}</Text>
                </View>
                {formVideos[key] && <Text style={styles.hasVideo}>▶ VIDEO</Text>}
                <Text style={styles.icon}>›</Text>
              </Pressable>
            ))}
          </View>
        );
      })}
    </GymSheet>
  );
}

const styles = StyleSheet.create({
  hasVideo: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 11 },
  search: { fontSize: 16 },
  trigger: { minHeight: 44, minWidth: 56, marginRight: 6, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.hairlineStrong },
  inline: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  link: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: .35 },
  intro: { gap: 4 },
  accent: { color: colors.accentHot, fontFamily: fonts.semiBold },
  pictures: { gap: 6 },
  pair: { flexDirection: "row", gap: 5 },
  frame: { flex: 1, backgroundColor: "#161818" },
  frameTitle: { flexDirection: "row", alignItems: "center", paddingHorizontal: 9, paddingVertical: 6, gap: 4 },
  position: { flex: 1, fontFamily: fonts.monoBold, fontSize: 11, color: colors.text },
  icon: { fontFamily: fonts.monoBold, fontSize: 16, color: colors.accentHot },
  figure: { width: "100%", alignSelf: "center", aspectRatio: 1.02, marginBottom: 6 },
  photo: { width: "100%", height: "100%" },
  large: { maxWidth: 317, aspectRatio: 1 },
  section: { color: colors.accentHot, fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: .8 },
  textGroup: { gap: 5 },
  warning: { borderLeftColor: colors.pr, borderLeftWidth: 2, paddingLeft: 12, gap: 5 },
  reference: { minHeight: 44, justifyContent: "center" },
  row: { flexDirection: "row", gap: 6, alignItems: "center", paddingVertical: 11, borderBottomWidth: 1, borderColor: colors.hairline },
  rowText: { flex: 1, gap: 2 },
});
