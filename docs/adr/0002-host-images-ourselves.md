# Host resized images instead of linking to Facebook's

Facebook's image URLs are signed and expire, so linking to them directly would leave broken pictures across the site. We store resized WebP copies in the repo and keep the originals outside it. Facebook's official post embed was the alternative that avoids storing images, but it is slower and its images do not count towards our own search presence.
