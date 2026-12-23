package br.app.prumo

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit

class ReleaseUpdateJob : JobService() {
    private val executor = Executors.newSingleThreadExecutor()
    private var task: Future<*>? = null

    override fun onStartJob(params: JobParameters): Boolean {
        if (!GitHubUpdates.enabled(this) || !GitHubUpdates.permissionGranted(this)) return false
        task = executor.submit {
            val retry = runCatching { GitHubUpdates.refresh(this) }.isFailure
            if (!Thread.currentThread().isInterrupted) jobFinished(params, retry)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        task?.cancel(true)
        return GitHubUpdates.enabled(this)
    }

    override fun onDestroy() {
        executor.shutdownNow()
        super.onDestroy()
    }

    companion object {
        private const val jobID = 4021

        fun configure(context: Context) {
            val scheduler = context.getSystemService(JobScheduler::class.java)
            if (!GitHubUpdates.configured() || !GitHubUpdates.enabled(context)) {
                scheduler.cancel(jobID)
            } else if (scheduler.getPendingJob(jobID) == null) {
                scheduler.schedule(JobInfo.Builder(jobID, ComponentName(context, ReleaseUpdateJob::class.java))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPeriodic(TimeUnit.HOURS.toMillis(6))
                    .setPersisted(true)
                    .build())
            }
        }
    }
}
