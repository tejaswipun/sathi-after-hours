@echo off
rem Sathi shared browser — double-click to open a clean Chrome profile the agent can drive.
rem Closing this window's Chrome is fine; just double-click again to reopen.
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --user-data-dir="C:\Users\tejaswi\sathi-chrome-profile" --remote-debugging-port=9222 --no-first-run --no-default-browser-check --start-maximized "https://www.facebook.com/"
