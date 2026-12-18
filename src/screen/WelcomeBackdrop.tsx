/**
 * Background of the sign-in screen (see /docs/customer, section 12):
 * - app-config `branding.app_welcome_video` set → the video, muted, on a loop;
 * - no video, or it cannot play (some iPhones cannot play WebM) → the home
 *   photo from app-config `branding.app_home_image`;
 * - no photo either, or it fails to load → the photo built into the app.
 *
 * The photo stays underneath while the video loads, so there is never a black
 * screen.
 */
import React, { useEffect, useState } from 'react';
import { ImageSourcePropType, StyleSheet, View } from 'react-native';
import Video from 'react-native-video';
import { useAppConfigStore } from '../store';
import { KenBurns } from './motion';

const BUILT_IN_PHOTO = require('../assest/images/logincar.jpg');

/** Our API runs behind ngrok while testing: skip its browser warning page. */
const MEDIA_HEADERS = { 'ngrok-skip-browser-warning': 'true' };

const WelcomeBackdrop = () => {
  const welcomeVideo = useAppConfigStore(state => state.config.welcomeVideo);
  const homeImage = useAppConfigStore(state => state.config.homeImage);

  const [videoFailed, setVideoFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  // The office can change them in the admin panel: try the new ones.
  useEffect(() => {
    setVideoFailed(false);
    setVideoReady(false);
  }, [welcomeVideo]);
  useEffect(() => {
    setImageFailed(false);
  }, [homeImage]);

  const photo: ImageSourcePropType =
    homeImage && !imageFailed
      ? { uri: homeImage, headers: MEDIA_HEADERS }
      : BUILT_IN_PHOTO;
  const showVideo = Boolean(welcomeVideo) && !videoFailed;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Shown until the video plays, and whenever there is no video. */}
      {!videoReady || !showVideo ? (
        <KenBurns
          key={homeImage && !imageFailed ? homeImage : 'built-in'}
          source={photo}
          onError={() => setImageFailed(true)}
        />
      ) : null}
      {showVideo && welcomeVideo ? (
        <Video
          source={{ uri: welcomeVideo, headers: MEDIA_HEADERS }}
          style={[StyleSheet.absoluteFill, !videoReady && styles.hidden]}
          resizeMode="cover"
          repeat
          muted
          volume={0}
          controls={false}
          paused={false}
          playInBackground={false}
          playWhenInactive={false}
          disableFocus
          ignoreSilentSwitch="obey"
          mixWithOthers="mix"
          shutterColor="transparent"
          onReadyForDisplay={() => setVideoReady(true)}
          onError={() => setVideoFailed(true)}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
});

export default WelcomeBackdrop;
