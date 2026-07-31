# Obszar roboczy protokołu wdrożeniowego

Edytowalny protokół VoiceLink z synchronizacją w chmurze — klient wypełnia pod publicznym linkiem, Ty widzisz te same dane po wejściu na ten sam adres.

## Jak to działa

1. **GitHub Pages** hostuje stronę (`index.html`)
2. **Firebase Firestore** przechowuje wypełnione pola i checkboxy
3. Klient i Ty używacie **tego samego linku** — po kliknięciu „Zapisz” dane trafiają do chmury
4. **Historia wersji** — przycisk „Cofnij” przywraca poprzednią zapisaną wersję
5. **Ochrona przed przypadkowym usunięciem** — przy kasowaniu dużej części tekstu pojawia się potwierdzenie
6. **Kopia lokalna** — dane zapisywane też w przeglądarce (localStorage) jako backup

## Szybki start (ok. 15 minut)

### 1. Repozytorium GitHub

```bash
cd "Dokument wdrożeniowy - specyfikacja"
git init
git add index.html workspace-*.js workspace-config.js icons/ README-WORKSPACE.md
git commit -m "Obszar roboczy protokołu VoiceLink"
git branch -M main
git remote add origin https://github.com/TWOJ_USER/voicelink-protokol.git
git push -u origin main
```

### 2. Włącz GitHub Pages

1. GitHub → repozytorium → **Settings** → **Pages**
2. Source: **Deploy from branch** → branch `main` → folder `/ (root)`
3. Zapisz — po chwili link będzie dostępny, np.:
   `https://TWOJ_USER.github.io/voicelink-protokol/`

### 3. Firebase (synchronizacja między Tobą a klientem)

1. Wejdź na [console.firebase.google.com](https://console.firebase.google.com)
2. **Utwórz projekt** (np. `voicelink-protokoly`)
3. **Build → Firestore Database → Create database** → tryb **Production** → region `europe-west1`
4. **Build → Firestore → Rules** — wklej:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /workspaces/{workspaceId} {
      allow read, write: if true;
      match /history/{historyId} {
        allow read, write: if true;
      }
    }
  }
}
```

> Id dokumentu (`bialasiewicz-hubert`) pełni rolę „hasła” — nie udostępniaj go publicznie poza klientem.

5. **Project settings → Your apps → Web** → zarejestruj aplikację
6. Skopiuj `firebaseConfig` do pliku `workspace-config.js`
7. Wypchnij zmiany na GitHub:

```bash
git add workspace-config.js
git commit -m "Konfiguracja Firebase"
git push
```

### 4. Link dla klienta

Wyślij klientowi:

```
https://TWOJ_USER.github.io/voicelink-protokol/?id=bialasiewicz-hubert
```

Ten sam link działa dla Ciebie — po zapisie klienta odśwież stronę (lub zapisz, gdy nie masz niezapisanych zmian), aby zobaczyć jego wpisy.

## Przyciski w pasku na dole

| Przycisk | Działanie |
|----------|-----------|
| **Zapisz** | Zapisuje do chmury + tworzy wpis w historii |
| **Cofnij** | Przywraca poprzednią wersję z historii |
| **PDF** | Druk / zapis jako PDF |
| **Pobierz HTML** | Pobiera wypełniony plik HTML na dysk |

## Regeneracja plików

Po zmianie `protokol-statyczny.html`:

```bash
node build-static-protokol.js   # opcjonalnie — wersja statyczna
node build-workspace.js         # regeneruje index.html
```

## Bezpieczeństwo

- Link z parametrem `?id=...` traktuj jak prywatny — każdy z linkiem może edytować dokument
- Dla wrażliwych danych medycznych rozważ dodanie reguł Firestore z tokenem w URL
- Firebase klucz API w `workspace-config.js` jest publiczny — to normalne; ochrona jest w regułach Firestore

## Pliki

| Plik | Opis |
|------|------|
| `index.html` | Edytowalny protokół (GitHub Pages) |
| `workspace-sync.js` | Zapis/odczyt Firebase + backup |
| `workspace-pagination.js` | Paginacja A4 + checkboxy |
| `workspace-config.js` | Konfiguracja Firebase (uzupełnij!) |
| `protokol-statyczny.html` | Wersja tylko do odczytu / PDF |
