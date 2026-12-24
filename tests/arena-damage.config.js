import {defineConfig} from '@playwright/test';
export default defineConfig({
 testDir:'.',testMatch:['arena-damage.spec.js','arena-mastery.spec.js','arena-powers.spec.js','arena-card-effects.spec.js','arena-matchup.spec.js','arena-refresh.spec.js','arena-hand.spec.js','arena-surface.spec.js','arena-experience.spec.js','piles.spec.js'],workers:1,
 projects:[
  {name:'chromium',use:{browserName:'chromium'}},
  {name:'firefox',testMatch:['arena-damage.spec.js','arena-hand.spec.js','arena-surface.spec.js','arena-experience.spec.js','piles.spec.js'],use:{browserName:'firefox'}}
 ],
 use:{baseURL:'http://127.0.0.1:8769',headless:true,trace:'retain-on-failure'},
 webServer:{command:'python3 -m http.server 8769 --bind 127.0.0.1 --directory public',cwd:'..',url:'http://127.0.0.1:8769',reuseExistingServer:!process.env.CI}
});

