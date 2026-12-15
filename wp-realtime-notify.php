<?php
/*
Plugin Name: WP Realtime Notify
Description: Pushes a live message to connected browsers when a post is published
Version: 1.0
Author: Gus
*/

if (!defined('ABSPATH')) exit;

class RealtimeNotify
{
    private $serverUrl = 'http://localhost:8080/notify';

    function __construct()
    {
        add_action('transition_post_status', [$this, 'onStatusChange'], 10, 3);
    }

    function onStatusChange($newStatus, $oldStatus, $post)
    {
        // Only a post that is being published now (not one updated after publishing)
        if ($newStatus !== 'publish' || $oldStatus === 'publish') return;
        if ($post->post_type !== 'post') return;
        if (!defined('REALTIME_NOTIFY_SECRET')) return;

        $message = [
            'message' => 'New post: ' . get_the_title($post),
            'url' => get_permalink($post)
        ];

        wp_remote_post($this->serverUrl, [
            'headers' => [
                'Content-Type' => 'application/json',
                'X-Notify-Secret' => REALTIME_NOTIFY_SECRET
            ],
            'body' => wp_json_encode($message),
            'timeout' => 3
        ]);
    }
}

$realtimeNotify = new RealtimeNotify();