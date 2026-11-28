import Constants, { ExecutionEnvironment } from 'expo-constants';
import { isDevice } from 'expo-device';
import { Platform } from 'react-native';

export function getNotifications(): typeof import('expo-notifications') | null {
  if (Platform.OS === 'web' || !isDevice || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return null;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Load synchronously after checking native push support.
  return require('expo-notifications');
}
