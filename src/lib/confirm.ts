import { Alert, Platform } from 'react-native';

// Alert.alert ne fait rien sur le web (et window.confirm est bloqué dans les aperçus).
// Sur le web, on exécute directement l'action ; sur mobile, on demande confirmation.
export function confirmAction(title: string, message: string | undefined, onConfirm: () => void, confirmLabel = 'Confirmer') {
  if (Platform.OS === 'web') {
    onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}
