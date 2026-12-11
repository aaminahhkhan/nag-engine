import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

/** Keep the illustrated room visible without passing a tap through to its furniture. */
export default function RoomInteractionBackdrop({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View
    accessibilityElementsHidden
    importantForAccessibility="no"
    onStartShouldSetResponder={() => true}
    style={[StyleSheet.absoluteFill, style]}
  />;
}
