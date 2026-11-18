# Putting Culture on your iPhone

There are three parts: get the app onto GitHub, switch on GitHub Pages (free hosting), then add it to your Home Screen. You do each part once. After that, updates go live by themselves.

## Part 1: Get the app onto GitHub

### Easiest: let Claude upload it

1. Make a free GitHub account at https://github.com/signup if you don't have one.
2. Connect GitHub to Claude: https://claude.ai/connect-github
3. On github.com, tap **+** (top right) → **New repository**.
   - Repository name: `culture-app`
   - Choose **Public** (free hosting only works for public projects; nothing personal is in it, your progress stays on your phone).
   - Leave everything else as it is and tap **Create repository**.
4. Tell Claude your GitHub username. Claude uploads the app for you.

### Or do it yourself on a computer

1. Download `culture-app-source.zip` from the project files and unzip it. You get a folder called `culture-app`.
2. Install **GitHub Desktop** from https://desktop.github.com and sign in with your GitHub account.
3. In GitHub Desktop: **File → Add local repository…** → choose the `culture-app` folder. It says the folder isn't a repository yet: click **create a repository**, then **Create repository**.
4. Click **Publish repository**. **Untick** "Keep this code private", then click **Publish repository**.

## Part 2: Switch on GitHub Pages

1. Open your repository on github.com (`https://github.com/YOUR-USERNAME/culture-app`).
2. Tap **Settings** (top of the repository page; on a phone it may be under the **…** menu).
3. In the left menu tap **Pages**.
4. Under **Build and deployment → Source**, choose **GitHub Actions**. That's all; there's nothing to save.
5. Tap the **Actions** tab at the top of the repository. You'll see "Deploy to GitHub Pages" running (a yellow dot). After about two minutes it turns into a green tick.
   - If it hasn't started, tap **Deploy to GitHub Pages** on the left, then **Run workflow** → **Run workflow**.
6. Your app is now at: **https://YOUR-USERNAME.github.io/culture-app/**

## Part 3: Install it on your iPhone

1. Open **Safari** on your iPhone and go to `https://YOUR-USERNAME.github.io/culture-app/`
2. Tap the **Share** button (the square with an arrow pointing up).
3. Scroll down, tap **Add to Home Screen**, then **Add**.
4. Open **Culture** from your Home Screen. Wait a few seconds the first time so it can save everything for offline use.

Start using it from the Home Screen icon, not from Safari: iPhone keeps their progress separate.

## Good to know

- **Backups:** your progress lives only on your phone. Every week or so, go to **Progress → ⚙︎ → Back up progress** and save the file to iCloud Drive. If you ever delete the app icon, its progress is deleted too; **Restore from file** brings it back.
- **Updates:** when new content or fixes are pushed to GitHub, the site updates by itself within a few minutes. Next time you open the app, a banner says "A new version is ready"; tap **Update**.
- **Offline:** after the first open, everything works without internet.
