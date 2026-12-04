import {router, type Href} from 'expo-router';

/** Return to the previous screen when available, otherwise replace the deep link. */
export function goBack(fallback:Href='/discover'){
  if(router.canGoBack())router.back();
  else router.replace(fallback);
}
