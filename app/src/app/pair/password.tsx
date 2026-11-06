import { useLocalSearchParams } from 'expo-router';
import { PasswordScreen } from '@/screens/pair/Password';

export default function Password() {
  const { link } = useLocalSearchParams<{ link?: string }>();
  return <PasswordScreen link={link} />;
}
