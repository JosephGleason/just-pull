import React, { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { formVideos, videoTime, videoURL } from "../guides/formVideos";
import type { GuideKey } from "../guides/catalog";
import { colors, fonts } from "../theme";
import { ui } from "./GymSheet";

export function FormVideo({ id }: { id: GuideKey }) {
  const [error, setError] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const stacked = Math.min(width, 540) - 36 < 276 * fontScale;
  const video = formVideos[id];
  if (!video) return null;
  const start = videoTime(video.start);
  const length = videoTime(video.length);
  const from = video.start ? ` from ${start}` : "";
  const openVideo = async (fromStart = false) => {
    setError(false);
    try {
      await Linking.openURL(videoURL(video, fromStart));
    } catch {
      setError(true);
    }
  };

  return (
    <View>
      <View style={[styles.bar, stacked && styles.column]}>
        <Pressable accessibilityRole="link"
          accessibilityLabel={`Watch form video. ${video.variation} by ${video.creator} on YouTube${from}`}
          onPress={() => openVideo()} style={({ pressed }) => [styles.video, stacked && styles.longVideo, pressed && styles.pressed]}>
          <View style={styles.play}>
            <Svg width={17} height={18} viewBox="0 0 17 18">
              <Path d="M3 1L16 9L3 17Z" fill={colors.textInverse} />
            </Svg>
          </View>
          <View style={styles.text}>
            <Text style={styles.title}>WATCH FORM VIDEO</Text>
            <Text style={styles.lift}>{video.variation} · {video.creator.replace(/ /g, "\u00a0")}</Text>
            <Text style={styles.info}>YouTube{video.start ? ` · From ${start}` : ` · ${length}`}</Text>
          </View>
        </Pressable>
        {video.start > 0 && <Pressable accessibilityRole="link"
          accessibilityLabel={`Watch full ${video.variation} video from the beginning on YouTube, ${length}`}
          onPress={() => openVideo(true)} style={({ pressed }) => [styles.full, stacked && styles.fullBelow, pressed && styles.pressed]}>
          <Text style={styles.sub}>Full video</Text>
          <Text style={styles.time}>{length}</Text>
        </Pressable>}
      </View>
      {video.note && <Text style={styles.note}>{video.note}</Text>}
      {error && <Text accessibilityRole="alert" style={styles.error}>Couldn’t open YouTube. Try again or use the pictures and steps here.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderWidth: 1, borderColor: colors.hairlineStrong, backgroundColor: colors.surfaceElevated,
    flexDirection: "row", alignItems: "stretch", flexWrap: "nowrap" },
  video: { flexGrow: 1, flexBasis: 197, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 10, minHeight: 56 },
  column: { flexDirection: "column" },
  longVideo: { flexBasis: "auto", flexGrow: 0 },
  fullBelow: { flexBasis: "auto", flexDirection: "row", flexWrap: "wrap", gap: 8, borderLeftWidth: 0,
    borderTopWidth: 1, borderTopColor: colors.hairlineStrong },
  pressed: { backgroundColor: colors.accentGlow },
  play: { width: 28, height: 28, justifyContent: "center", alignItems: "center", backgroundColor: colors.accent },
  text: { flex: 1, gap: 2 },
  title: { color: colors.accentHot, fontSize: 12, fontFamily: fonts.monoBold, letterSpacing: .4 },
  lift: { color: colors.text, fontSize: 14, lineHeight: 18, fontFamily: fonts.semiBold },
  info: { color: "#B9B4AA", fontSize: 13, lineHeight: 17, fontFamily: fonts.medium },
  full: { flexGrow: 0, flexBasis: 82, minHeight: 44, paddingVertical: 6, paddingHorizontal: 6, justifyContent: "center",
    alignItems: "center", gap: 2, borderLeftWidth: 1, borderLeftColor: colors.hairlineStrong },
  sub: { color: colors.text, fontFamily: fonts.medium, fontSize: 14 },
  time: { color: "#B9B4AA", fontFamily: fonts.monoMedium, fontSize: 12 },
  note: { ...ui.detail, marginTop: 6 },
  error: { ...ui.error, marginTop: 6 },
});
