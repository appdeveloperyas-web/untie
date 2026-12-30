// In a browser the list is an ordinary page.
import { useLocalSearchParams } from 'expo-router'; import { useEffect } from 'react';
export default function Buy() { const { l = '' } = useLocalSearchParams<{ l: string }>(); useEffect(() => { location.replace('/gift.html#' + l); }, [l]); return null; }
