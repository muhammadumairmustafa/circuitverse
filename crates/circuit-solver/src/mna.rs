/// Dense linear solver using Gaussian elimination with partial pivoting.
/// Returns `Err(pivot_row)` if the matrix is singular within `tol`.
pub fn solve_linear_system(mut a: Vec<Vec<f64>>, mut b: Vec<f64>, tol: f64) -> Result<Vec<f64>, usize> {
    let n = b.len();
    if n == 0 {
        return Ok(vec![]);
    }

    for col in 0..n {
        // Partial pivoting
        let mut pivot_row = col;
        let mut max_val = a[col][col].abs();
        for row in (col + 1)..n {
            let v = a[row][col].abs();
            if v > max_val {
                max_val = v;
                pivot_row = row;
            }
        }

        if !max_val.is_finite() || max_val < tol {
            return Err(col);
        }

        if pivot_row != col {
            a.swap(col, pivot_row);
            b.swap(col, pivot_row);
        }

        let pivot = a[col][col];
        for row in (col + 1)..n {
            let factor = a[row][col] / pivot;
            if factor == 0.0 {
                continue;
            }
            a[row][col] = 0.0;
            for k in (col + 1)..n {
                a[row][k] -= factor * a[col][k];
            }
            b[row] -= factor * b[col];
        }
    }

    // Back substitution
    let mut x = vec![0.0; n];
    for i in (0..n).rev() {
        let mut sum = b[i];
        for k in (i + 1)..n {
            sum -= a[i][k] * x[k];
        }
        x[i] = sum / a[i][i];
        if !x[i].is_finite() {
            return Err(i);
        }
    }

    Ok(x)
}
