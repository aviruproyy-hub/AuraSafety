import { test, expect } from '@playwright/test';

test.describe('AuraSafety Core Flows', () => {
    const baseURL = 'http://localhost:5173';

    test.beforeEach(async ({ page }) => {
        // Navigate to the app before each test
        await page.goto(baseURL);
    });

    test('Landing page loads and applies dark mode', async ({ page }) => {
        // Check title
        await expect(page).toHaveTitle(/client/);

        // Check that the dark class is heavily applied on the HTML root
        const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        expect(isDark).toBeTruthy();

        // Verify main hero text is visible
        await expect(page.locator('text=Stay Awake')).toBeVisible();
        await expect(page.locator('text=Next-Gen AI Driver Protection')).toBeVisible();
    });

    test('Navigation to Dashboard via Login', async ({ page }) => {
        // Click View Dashboard or Login
        await page.click('text=View Dashboard');

        // Should route to /login
        await expect(page).toHaveURL(/.*\/login/);

        // Verify login form is present
        await expect(page.locator('text=Welcome back')).toBeVisible();
        await expect(page.locator('input[type="email"]')).toBeVisible();

        // Click Sign In (mock logic routes straight to dashboard)
        await page.click('button:has-text("Sign In")');

        // Should arrive at dashboard
        await expect(page).toHaveURL(/.*\/dashboard/);

        // Verify dashboard elements
        await expect(page.locator('text=Safety Score')).toBeVisible();
        await expect(page.locator('text=Total Trips')).toBeVisible();
    });

    test('Navigation to Setup / Register', async ({ page }) => {
        // Go back to landing just to be safe
        await page.goto(baseURL);

        // Click Get Started or Start Monitoring
        await page.click('text=Start Monitoring');

        // Should route to /register
        await expect(page).toHaveURL(/.*\/register/);

        // Verify register form is present
        await expect(page.locator('text=Create an account')).toBeVisible();
        await expect(page.locator('input[id="name"]')).toBeVisible();
        await expect(page.locator('button:has-text("Create Account")')).toBeVisible();
    });

    test('Navigate to Live Monitor and load camera UI', async ({ page }) => {
        // Direct navigation to bypass auth mock
        await page.goto(`${baseURL}/monitor`);

        // The SOS button or Camera feed should be visible
        await expect(page.locator('text=Live Detection')).toBeVisible();

        // Check for drowsiness and crash metrics
        await expect(page.locator('text=Drowsiness Status')).toBeVisible();
        await expect(page.locator('text=G-Force')).toBeVisible();
    });
});
