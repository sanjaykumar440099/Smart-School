import {defineConfig} from '@playwright/test'
export default defineConfig({
testDir:'./tests/e2e',workers:1,timeout:540000,expect:{timeout:8000},
outputDir:'qa-reports/results/'+process.env.QA_MODE,
reporter:[['list'],['html',{outputFolder:'qa-reports/html',open:'never'}],['json',{outputFile:'qa-reports/results.json'}]],
use:{baseURL:'http://green-valley-school.localhost:4300',channel:'chrome',serviceWorkers:'block',viewport:{width:1440,height:900},launchOptions:{slowMo:process.env.QA_MODE==='headed'?350:0},actionTimeout:6000}
})