import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import {cleanTemporaryFiles} from './tempCache';
import {prunePublicVersion} from './publicVersionCache';
const task='kr-public-cache-maintenance';
TaskManager.defineTask(task,async()=>{try{await prunePublicVersion();cleanTemporaryFiles();return BackgroundTask.BackgroundTaskResult.Success;}catch{return BackgroundTask.BackgroundTaskResult.Failed;}});
export async function registerMaintenance(){if(await BackgroundTask.getStatusAsync()!==BackgroundTask.BackgroundTaskStatus.Available)return;if(!await TaskManager.isTaskRegisteredAsync(task))await BackgroundTask.registerTaskAsync(task,{minimumInterval:720});}
