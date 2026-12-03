import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { usePublicationAudio } from '@/lib/api/publicationAudio';
import type { Publication } from '@/domain/publication';

function MusicPlayback({ uri, size = 42 }: { index: 0 | 1 | 2; uri?: string; size?: number }) {
  const player = useAudioPlayer(null);
  const audio=usePublicationAudio(uri);
  const loaded=React.useRef<string|null>(null);
  const status = useAudioPlayerStatus(player);
  const toggle = () => {
    if (!uri||audio.loading) return;
    if(loaded.current!==uri){void audio.get().then(source=>{if(source){player.replace(source);loaded.current=uri;player.play();}});return;}
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish) void player.seekTo(0);
      player.play();
    }
  };

  return (
    <Pressable
      onPress={toggle}
      disabled={audio.loading}
      accessibilityRole="button"
      accessibilityLabel={status.playing ? 'Pause' : audio.error?'Réessayer la lecture':'Écouter'}
      style={[styles.playButton, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Ionicons name={status.playing ? 'pause' : 'play'} size={Math.round(size * 0.50)} color="#FFFFFF" />
    </Pressable>
  );
}

/** Sibling audio control: never nest a button inside the story's Pressable on web. */
export function AudioCorner({ item, width, height }: { item: Publication; width: number; height: number }) {
  if (item.type !== 'music' || !item.audioUrl) return null;
  // Center the control on the tape reels, below the handwritten title strip.
  const size = Math.min(42, Math.max(31, width * 0.20));
  const tiny = width < 225;
  return (
    <View style={{
      position: 'absolute', zIndex: 5,
      left: (width - size) / 2,
      top: (height - size) / 2 + (tiny ? 7 : 11),
    }}>
      <MusicPlayback index={item.audioIndex} uri={item.audioUrl} size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  playButton: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,0.63)',
    alignItems: 'center', justifyContent: 'center',
  },
});
