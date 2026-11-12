import * as SecureStore from 'expo-secure-store';

const PIN_KEY = 'user_pin';

export async function guardarPin(pin: string) {
  await SecureStore.setItemAsync(PIN_KEY, pin);
}

export async function verificarPin(pin: string) {
  const storedPin = await SecureStore.getItemAsync(PIN_KEY);
  return storedPin === pin;
}

export async function existePin() {
  const storedPin = await SecureStore.getItemAsync(PIN_KEY);
  return storedPin !== null;
}

export async function borrarPin() {
  await SecureStore.deleteItemAsync(PIN_KEY);
}
